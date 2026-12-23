import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { authorizeAmaGTool } from '@/agent/core/AmaGApprovalService';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([key]) => key !== 'user_id')
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** POST /api/agent/sync-solution — escritura con identidad y aprobación AMA-G. */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    const solution = await request.json().catch(() => null);
    if (
      !solution ||
      typeof solution !== 'object' ||
      Array.isArray(solution) ||
      typeof solution.error_signature !== 'string' ||
      !solution.error_signature.trim()
    ) {
      return NextResponse.json(
        { error: 'Solución inválida: se requiere error_signature' },
        { status: 400 },
      );
    }

    // El propietario nunca procede del payload.
    const solutionData = { ...solution };
    delete solutionData.user_id;
    const requestId = typeof solution.requestId === 'string' && UUID_PATTERN.test(solution.requestId)
      ? solution.requestId
      : randomUUID();
    delete solutionData.requestId;

    const payloadHash = createHash('sha256').update(canonicalJson(solutionData)).digest('hex');
    const resource = `agent_solutions:${user.id}:${solution.error_signature.trim()}:${payloadHash}`;

    const decision = await authorizeAmaGTool({
      requesterId: user.id,
      requestId,
      executorId: 'api:agent-sync-solution',
      toolName: 'agent.sync_solution',
      action: 'agent_solutions.upsert',
      resource,
      risk: 'medium',
    });

    if (!decision.allowed) {
      return NextResponse.json({
        success: false,
        approvalRequired: true,
        requestId,
        reason: decision.reason,
      }, { status: 202 });
    }

    const { error } = await serviceClient.from('agent_solutions').upsert(
      {
        ...solutionData,
        user_id: user.id,
        synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,error_signature' },
    );

    if (error) {
      return NextResponse.json({ success: false, requestId, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, requestId, syncedAt: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}
