import { createHash } from 'node:crypto';
import { serviceClient } from '../../lib/auth';

export type AmaGRisk = 'low' | 'medium' | 'high' | 'critical';

export interface AmaGAuthorizationInput {
  requesterId: string;
  requestId: string;
  executorId: string;
  toolName: string;
  action: string;
  resource: string;
  risk: AmaGRisk;
}

export interface AmaGDecision {
  allowed: boolean;
  reason: string;
}

export function createAmaGRequestHash(input: AmaGAuthorizationInput): string {
  const canonical = JSON.stringify({
    requestId: input.requestId,
    requesterId: input.requesterId,
    executorId: input.executorId,
    toolName: input.toolName,
    action: input.action,
    resource: input.resource,
    risk: input.risk,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

async function writeAudit(
  input: AmaGAuthorizationInput,
  approved: boolean,
  metadata: Record<string, unknown> = {},
) {
  const { error } = await serviceClient.from('agent_audit_logs').insert({
    user_id: input.requesterId,
    action: input.action,
    resource: input.resource,
    approved,
    metadata: {
      request_id: input.requestId,
      executor_id: input.executorId,
      tool_name: input.toolName,
      risk: input.risk,
      ...metadata,
    },
  });
  if (error) throw new Error(`AMA-G audit write failed: ${error.message}`);
}

/**
 * Low-risk read-only operations may proceed with authenticated identity and
 * successful audit persistence. Medium/high/critical operations require an
 * exact, unexpired, human-approved record and atomic one-time consumption.
 */
export async function authorizeAmaGTool(
  input: AmaGAuthorizationInput,
): Promise<AmaGDecision> {
  if (
    !input.requesterId ||
    !input.requestId ||
    !input.executorId ||
    !input.toolName ||
    !input.action ||
    !input.resource
  ) {
    return { allowed: false, reason: 'Identidad o descriptor incompleto; denegación por seguridad.' };
  }

  const requestHash = createAmaGRequestHash(input);

  if (input.risk === 'low') {
    await writeAudit(input, true, { decision: 'auto_allowed_low_risk' });
    return { allowed: true, reason: 'Operación de bajo riesgo auditada.' };
  }

  const { data: existing, error: lookupError } = await serviceClient
    .from('ama_g_approvals')
    .select('id,status,expires_at')
    .eq('request_hash', requestHash)
    .maybeSingle();

  if (lookupError) {
    return { allowed: false, reason: 'No se pudo consultar el registro de aprobaciones; denegación por seguridad.' };
  }

  if (!existing) {
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const { error: insertError } = await serviceClient.from('ama_g_approvals').insert({
      request_id: input.requestId,
      requester_id: input.requesterId,
      executor_id: input.executorId,
      tool_name: input.toolName,
      action: input.action,
      resource: input.resource,
      risk: input.risk,
      request_hash: requestHash,
      status: 'pending',
      expires_at: expiresAt,
    });

    if (insertError) {
      // A concurrent request may have inserted the same hash. Re-read below.
      const { data: concurrent, error: concurrentError } = await serviceClient
        .from('ama_g_approvals')
        .select('id,status')
        .eq('request_hash', requestHash)
        .maybeSingle();
      if (concurrentError || !concurrent) {
        return { allowed: false, reason: 'No se pudo registrar la solicitud de aprobación.' };
      }
      await writeAudit(input, false, {
        decision: 'approval_pending',
        approval_id: concurrent.id,
        status: concurrent.status,
      });
      return { allowed: false, reason: `Aprobación humana pendiente (ID: ${concurrent.id}).` };
    }

    const { data: created } = await serviceClient
      .from('ama_g_approvals')
      .select('id')
      .eq('request_hash', requestHash)
      .maybeSingle();
    await writeAudit(input, false, {
      decision: 'approval_pending',
      approval_id: created?.id ?? null,
    });
    return {
      allowed: false,
      reason: `Se requiere aprobación humana previa. Solicitud: ${created?.id ?? 'registrada'}.`,
    };
  }

  if (existing.status !== 'approved') {
    await writeAudit(input, false, {
      decision: 'approval_not_usable',
      approval_id: existing.id,
      status: existing.status,
    });
    return {
      allowed: false,
      reason: `La aprobación no está disponible (estado: ${existing.status}).`,
    };
  }

  const { data: consumed, error: consumeError } = await serviceClient.rpc(
    'consume_ama_g_approval',
    {
      p_request_id: input.requestId,
      p_requester_id: input.requesterId,
      p_executor_id: input.executorId,
      p_tool_name: input.toolName,
      p_action: input.action,
      p_resource: input.resource,
      p_risk: input.risk,
      p_request_hash: requestHash,
    },
  );

  if (consumeError || consumed !== true) {
    await writeAudit(input, false, {
      decision: 'approval_consume_failed',
      approval_id: existing.id,
    });
    return { allowed: false, reason: 'La aprobación ha caducado, ya se consumió o no coincide exactamente.' };
  }

  await writeAudit(input, true, {
    decision: 'approved_and_consumed',
    approval_id: existing.id,
  });
  return { allowed: true, reason: 'Aprobación humana exacta consumida correctamente.' };
}
