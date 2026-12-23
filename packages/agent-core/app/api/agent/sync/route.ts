import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { authorizeAmaGTool } from '@/agent/core/AmaGApprovalService';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** POST /api/agent/sync — snapshot de proyecto con propiedad y aprobación. */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    const body = await request.json().catch(() => ({}));
    const { projectId, metadata, stats, fileIndex } = body;
    if (typeof projectId !== 'string' || !UUID_PATTERN.test(projectId)) {
      return NextResponse.json({ error: 'projectId debe ser un UUID válido' }, { status: 400 });
    }
    if (fileIndex !== undefined && (!Array.isArray(fileIndex) || fileIndex.length > 500)) {
      return NextResponse.json({ error: 'fileIndex debe ser un array de hasta 500 elementos' }, { status: 400 });
    }

    // Evita que un usuario escriba snapshots asociados a proyectos ajenos.
    const { data: project, error: projectError } = await serviceClient
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (projectError) {
      return NextResponse.json({ error: 'No se pudo verificar la propiedad del proyecto' }, { status: 500 });
    }
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado o no pertenece al usuario' }, { status: 404 });
    }

    const safeMetadata = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
    const safeStats = stats && typeof stats === 'object' && !Array.isArray(stats) ? stats : {};
    const safeFileIndex = Array.isArray(fileIndex) ? fileIndex : [];
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ projectId, metadata: safeMetadata, stats: safeStats, fileIndex: safeFileIndex }))
      .digest('hex');
    const requestId = typeof body.requestId === 'string' && UUID_PATTERN.test(body.requestId)
      ? body.requestId
      : randomUUID();

    const decision = await authorizeAmaGTool({
      requesterId: user.id,
      requestId,
      executorId: 'api:agent-project-sync',
      toolName: 'agent.sync_project',
      action: 'agent_state.project_snapshot_upsert',
      resource: `agent_state:${user.id}:${projectId}:${payloadHash}`,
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

    const { error } = await serviceClient.from('agent_state').upsert(
      {
        // Clave por propietario: evita colisiones entre usuarios/proyectos.
        key: `project_sync:${user.id}:${projectId}`,
        value: {
          projectId,
          userId: user.id,
          metadata: safeMetadata,
          stats: safeStats,
          fileIndex: safeFileIndex,
          syncedAt: new Date().toISOString(),
          source: 'ide-sync',
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );

    if (error) {
      return NextResponse.json({ success: false, requestId, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      requestId,
      projectId,
      files: safeFileIndex.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}
