import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, serviceClient } from '@/lib/auth';

/**
 * POST /api/mcp/sync
 *
 * Ingesta de fuentes del contrato IDE↔Agente.
 * La identidad del propietario procede exclusivamente del JWT validado.
 */
const MAX_CONTENT_LENGTH = 100_000;

export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { server, file_path, content, metadata } = body;
    if (
      typeof server !== 'string' || !server.trim() ||
      typeof file_path !== 'string' || !file_path.trim()
    ) {
      return NextResponse.json({ error: 'server y file_path requeridos' }, { status: 400 });
    }

    const { error } = await serviceClient.from('kb_sources').upsert(
      {
        server: server.trim(),
        file_path: file_path.trim(),
        content: typeof content === 'string' ? content.slice(0, MAX_CONTENT_LENGTH) : null,
        metadata: metadata ?? {},
        user_id: user.id,
        synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,server,file_path' }
    );

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, server: server.trim(), file_path: file_path.trim() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
