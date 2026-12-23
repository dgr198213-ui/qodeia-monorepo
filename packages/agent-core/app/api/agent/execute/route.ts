import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withToolExecutionIdentity } from '@/agent/core/ToolAuthorizationBroker';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { verifyProjectOwnership } from '@/lib/projectAccess';
import { createCEOOrchestrator } from '@/agent/core/CEOOrchestrator';

export const maxDuration = 60;

/**
 * POST /api/agent/execute
 *
 * Ejecución de tareas estructuradas del contrato IDE↔Agente
 * (AgentApiClient.executeTask). Payload:
 * { task: { type, description, files[], options }, projectId?, context? }
 *
 * Convierte la tarea en una instrucción para el CEOOrchestrator y registra
 * la ejecución en `tasks` para trazabilidad.
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const { user, error } = await requireAdmin(request);
    if (error) return error;

    const body = await request.json().catch(() => ({}));
    const { task, projectId, context } = body;
    const requestId = typeof body.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
      ? body.requestId
      : randomUUID();
    if (!task?.type && !task?.description) {
      return NextResponse.json({ error: 'Tarea inválida: se requiere type o description' }, { status: 400 });
    }
    if (task.description !== undefined && task.description !== null &&
        (typeof task.description !== 'string' || task.description.length > 20000)) {
      return NextResponse.json({ error: 'description debe ser texto de hasta 20000 caracteres' }, { status: 400 });
    }
    const taskDescription = typeof task.description === 'string' ? task.description : '';
    const taskType = typeof task.type === 'string' && task.type.trim() ? task.type.trim() : 'general';
    if (task.files !== undefined && (!Array.isArray(task.files) || task.files.length > 100)) {
      return NextResponse.json({ error: 'files debe ser un array de hasta 100 elementos' }, { status: 400 });
    }
    if (Array.isArray(task.files) && task.files.some((file: unknown) =>
      typeof file === 'string'
        ? file.length > 1000
        : !file || typeof file !== 'object' ||
          typeof (file as { path?: unknown }).path !== 'string' ||
          (file as { path: string }).path.length > 1000
    )) {
      return NextResponse.json({ error: 'Cada archivo debe contener una ruta válida de hasta 1000 caracteres' }, { status: 400 });
    }
    if (context?.content !== undefined &&
        (typeof context.content !== 'string' || context.content.length > 100000)) {
      return NextResponse.json({ error: 'context.content debe ser texto de hasta 100000 caracteres' }, { status: 400 });
    }
    if (projectId !== undefined && projectId !== null) {
      const access = await verifyProjectOwnership(projectId, user.id);
      if (access.ok === false) return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const filesSection = task.files?.length
      ? `\nARCHIVOS IMPLICADOS:\n${task.files.map((f: any) => `- ${typeof f === 'string' ? f : f.path}`).join('\n')}`
      : '';
    const contextSection = context?.content
      ? `\nCONTEXTO DEL PROYECTO:\n${context.content}\n`
      : '';

    const instruction = `TAREA [${taskType}]: ${taskDescription}${filesSection}${contextSection}`;

    const ceo = await createCEOOrchestrator();
    const result = await withToolExecutionIdentity(
      { requesterId: user.id, requestId },
      () => ceo.processRequest({
        userMessage: instruction,
        sessionId: user.id,
        context: projectId ? `project:${projectId}` : 'task-execution',
      }),
    );

    // Trazabilidad best-effort usando el esquema real de tasks.
    // Sin projectId no se persiste: la tabla aplica RLS por propiedad de proyecto.
    if (projectId) {
      const { error: persistError } = await serviceClient.from('tasks').insert({
        project_id: projectId,
        title: `${taskType}: ${(taskDescription || 'Tarea QODEIA').slice(0, 180)}`,
        description: taskDescription,
        status: result.success ? 'completed' : 'failed',
        priority: 5,
        completed_at: result.success ? new Date().toISOString() : null,
        metadata: {
          requester_id: user.id,
          request_id: requestId,
          task_type: taskType,
          result: result.response,
          delegated_tasks: result.delegatedTasks,
        },
      });
      if (persistError) {
        // best-effort: el fallo de auditoría no cambia el resultado de ejecución.
      }
    }

    return NextResponse.json({
      requestId,
      success: result.success,
      status: result.success ? 'completed' : 'error',
      response: result.response,
      result: result.response,
      metadata: {
        duration: Date.now() - startTime,
        delegatedTasks: result.delegatedTasks,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
