import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** GET /api/agent/approvals — bandeja de aprobaciones para administradores. */
export async function GET(request: NextRequest) {
  const { user, error } = await requireAdmin(request);
  if (error) return error;

  const requestId = request.nextUrl.searchParams.get('requestId');
  if (requestId && !UUID_PATTERN.test(requestId)) {
    return NextResponse.json({ error: 'requestId inválido' }, { status: 400 });
  }

  let query = serviceClient
    .from('ama_g_approvals')
    .select('id,request_id,requester_id,executor_id,tool_name,action,resource,risk,status,expires_at,approved_by,approved_at,decided_by,decided_at,consumed_at,created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (requestId) query = query.eq('request_id', requestId);

  const { data, error: dbError } = await query;
  if (dbError) {
    return NextResponse.json({ error: 'No se pudieron consultar las aprobaciones' }, { status: 500 });
  }

  return NextResponse.json({ approvals: data ?? [], administratorId: user.id });
}
