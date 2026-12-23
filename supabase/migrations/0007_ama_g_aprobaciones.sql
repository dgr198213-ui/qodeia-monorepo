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
