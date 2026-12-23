import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** POST /api/agent/approvals/decide — decisión humana autenticada. */
export async function POST(request: NextRequest) {
  const { user, error } = await requireAdmin(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const approvalId = body?.approvalId;
  const decision = body?.decision;

  if (typeof approvalId !== 'string' || !UUID_PATTERN.test(approvalId)) {
    return NextResponse.json({ error: 'approvalId inválido' }, { status: 400 });
  }
  if (decision !== 'approve' && decision !== 'reject') {
    return NextResponse.json({ error: 'decision debe ser approve o reject' }, { status: 400 });
  }

  const { data, error: rpcError } = await serviceClient.rpc('decide_ama_g_approval', {
    p_approval_id: approvalId,
    p_approver_id: user.id,
    p_decision: decision,
  });

  if (rpcError) {
    return NextResponse.json({ error: 'No se pudo registrar la decisión; no se ha autorizado la acción' }, { status: 500 });
  }

  const status = data as string;
  if (status === 'separation_of_duties') {
    return NextResponse.json({
      error: 'Las acciones de riesgo alto o crítico requieren un aprobador distinto del solicitante.',
      status,
    }, { status: 403 });
  }
  if (status === 'not_found') return NextResponse.json({ error: 'Aprobación no encontrada' }, { status: 404 });
  if (status === 'not_pending' || status === 'expired') {
    return NextResponse.json({ error: 'La aprobación ya no está pendiente o ha caducado', status }, { status: 409 });
  }
  if (status !== 'approved' && status !== 'rejected') {
    return NextResponse.json({ error: 'Decisión no aplicada', status }, { status: 400 });
  }

  return NextResponse.json({ success: true, approvalId, status, approverId: user.id });
}
