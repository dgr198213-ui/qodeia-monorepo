-- =============================================================
-- 0007 · AMA-G: aprobaciones persistentes y consumo atómico
-- No habilita herramientas por sí sola. El broker debe exigir identidad
-- autenticada y una aprobación exacta antes de cualquier acción sensible.
-- =============================================================

CREATE TABLE IF NOT EXISTS public.ama_g_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL,
    requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    executor_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    risk TEXT NOT NULL CHECK (risk IN ('low', 'medium', 'high', 'critical')),
    request_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'consumed', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 minutes'),
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_ama_g_approvals_requester
    ON public.ama_g_approvals (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ama_g_approvals_pending
    ON public.ama_g_approvals (status, expires_at)
    WHERE status = 'pending';

ALTER TABLE public.ama_g_approvals ENABLE ROW LEVEL SECURITY;
-- Sin políticas para authenticated: toda lectura/escritura pasa por
-- endpoints server-side que verifican identidad y rol.

-- Consumo atómico: una aprobación solo puede autorizar una ejecución exacta,
-- una vez, antes de caducar. El UPDATE condicional evita carreras/replay.
CREATE OR REPLACE FUNCTION public.consume_ama_g_approval(
    p_request_id UUID,
    p_requester_id UUID,
    p_executor_id TEXT,
    p_tool_name TEXT,
    p_action TEXT,
    p_resource TEXT,
    p_risk TEXT,
    p_request_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    consumed_id UUID;
BEGIN
    UPDATE public.ama_g_approvals
       SET status = 'consumed',
           consumed_at = now(),
           updated_at = now()
     WHERE request_id = p_request_id
       AND requester_id = p_requester_id
       AND executor_id = p_executor_id
       AND tool_name = p_tool_name
       AND action = p_action
       AND resource = p_resource
       AND risk = p_risk
       AND request_hash = p_request_hash
       AND status = 'approved'
       AND expires_at > now()
       AND consumed_at IS NULL
    RETURNING id INTO consumed_id;

    RETURN consumed_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ama_g_approval(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ama_g_approval(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO service_role;


-- Decisión humana serializada y auditada en la misma transacción.
CREATE OR REPLACE FUNCTION public.decide_ama_g_approval(
    p_approval_id UUID,
    p_approver_id UUID,
    p_decision TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    approval_row public.ama_g_approvals%ROWTYPE;
    next_status TEXT;
BEGIN
    IF p_decision NOT IN ('approve', 'reject') THEN
        RETURN 'invalid_decision';
    END IF;

    SELECT * INTO approval_row
      FROM public.ama_g_approvals
     WHERE id = p_approval_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RETURN 'not_found';
    END IF;
    IF approval_row.status <> 'pending' THEN
        RETURN 'not_pending';
    END IF;
    IF approval_row.expires_at <= now() THEN
        UPDATE public.ama_g_approvals
           SET status = 'expired', updated_at = now()
         WHERE id = p_approval_id;
        RETURN 'expired';
    END IF;
    IF p_decision = 'approve'
       AND approval_row.risk IN ('high', 'critical')
       AND approval_row.requester_id = p_approver_id THEN
        RETURN 'separation_of_duties';
    END IF;

    next_status := CASE WHEN p_decision = 'approve' THEN 'approved' ELSE 'rejected' END;

    UPDATE public.ama_g_approvals
       SET status = next_status,
           approved_by = CASE WHEN p_decision = 'approve' THEN p_approver_id ELSE NULL END,
           approved_at = CASE WHEN p_decision = 'approve' THEN now() ELSE NULL END,
           decided_by = p_approver_id,
           decided_at = now(),
           updated_at = now()
     WHERE id = p_approval_id;

    INSERT INTO public.agent_audit_logs (
        user_id, action, resource, approved, metadata
    ) VALUES (
        approval_row.requester_id,
        CASE WHEN p_decision = 'approve'
             THEN 'ama_g.approval.approved'
             ELSE 'ama_g.approval.rejected' END,
        approval_row.resource,
        p_decision = 'approve',
        jsonb_build_object(
            'approval_id', approval_row.id,
            'request_id', approval_row.request_id,
            'approver_id', p_approver_id,
            'executor_id', approval_row.executor_id,
            'tool_name', approval_row.tool_name,
            'action', approval_row.action,
            'risk', approval_row.risk
        )
    );

    RETURN next_status;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_ama_g_approval(UUID, UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_ama_g_approval(UUID, UUID, TEXT)
    TO service_role;


-- Consume OAuth state de MCP una sola vez. El estado está ligado al usuario
-- que inició OAuth y caduca a los 10 minutos; el DELETE es atómico.
CREATE OR REPLACE FUNCTION public.consume_mcp_oauth_state(p_state TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    state_value JSONB;
    expires_at_value TIMESTAMPTZ;
BEGIN
    IF p_state IS NULL OR p_state !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
        RETURN NULL;
    END IF;

    DELETE FROM public.agent_state
     WHERE key = 'oauth_state_' || p_state
    RETURNING value INTO state_value;

    IF state_value IS NULL THEN
        RETURN NULL;
    END IF;

    BEGIN
        expires_at_value := (state_value->>'expires_at')::TIMESTAMPTZ;
    EXCEPTION WHEN OTHERS THEN
        RETURN NULL;
    END;

    IF expires_at_value IS NULL OR expires_at_value <= now() THEN
        RETURN NULL;
    END IF;

    RETURN state_value;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_mcp_oauth_state(TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_mcp_oauth_state(TEXT)
    TO service_role;
