import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { authorizeAmaGTool } from '@/agent/core/AmaGApprovalService';

const MAX_CONTENT_LENGTH = 100_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** POST /api/mcp/sync — escritura de conocimiento con autorización AMA-G. */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    const body = await request.json().catch(() => ({}));
    const { server, file_path, content, metadata } = body;
    if (
      typeof server !== 'string' || !server.trim() ||
      typeof file_path !== 'string' || !file_path.trim()
    ) {
      return NextResponse.json({ error: 'server y file_path requeridos' }, { status: 400 });
    }
    if (content !== undefined && content !== null && typeof content !== 'string') {
      return NextResponse.json({ error: 'content debe ser texto' }, { status: 400 });
    }

    const safeContent = typeof content === 'string' ? content.slice(0, MAX_CONTENT_LENGTH) : null;
    const safeMetadata = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
    const requestId = typeof body.requestId === 'string' && UUID_PATTERN.test(body.requestId)
      ? body.requestId
      : randomUUID();
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ content: safeContent, metadata: safeMetadata }))
      .digest('hex');
    const resource = `kb_sources:${user.id}:${server.trim()}:${file_path.trim()}:${payloadHash}`;

    const decision = await authorizeAmaGTool({
      requesterId: user.id,
      requestId,
      executorId: 'api:mcp-sync',
      toolName: 'mcp.sync_source',
      action: 'kb_sources.upsert',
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

    const { error } = await serviceClient.from('kb_sources').upsert(
      {
        server: server.trim(),
        file_path: file_path.trim(),
        content: safeContent,
        metadata: safeMetadata,
        user_id: user.id,
        synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,server,file_path' },
    );

    if (error) {
      return NextResponse.json({ success: false, requestId, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      requestId,
      server: server.trim(),
      file_path: file_path.trim(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}
