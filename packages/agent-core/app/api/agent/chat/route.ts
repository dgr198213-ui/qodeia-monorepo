import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withToolExecutionIdentity } from '@/agent/core/ToolAuthorizationBroker';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { verifyProjectOwnership } from '@/lib/projectAccess';
import { createCEOOrchestrator } from '@/agent/core/CEOOrchestrator';

export const maxDuration = 60;

/**
 * POST /api/agent/chat
 *
 * Chat conversacional del contrato IDE↔Agente (AgentApiClient.chat).
 * Payload: { message, projectId?, conversationId?, context? }
 * donde context puede traer contenido precomputado por el CME del IDE
 * ({ content, strategy, tokens, cached, source }).
 *
 * Fachada fina sobre el CEOOrchestrator: enriquece el mensaje con el
 * contexto recibido y persiste el intercambio en `messages`.
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const { user, error } = await requireAdmin(request);
    if (error) return error;

    const body = await request.json().catch(() => ({}));
    const { message, projectId, context } = body;
    if (projectId !== undefined && projectId !== null) {
      const access = await verifyProjectOwnership(projectId, user.id);
      if (access.ok === false) return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const sessionId = typeof body.conversationId === 'string' && body.conversationId.length <= 200
      ? body.conversationId
      : user.id;
    const requestId = typeof body.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
      ? body.requestId
      : randomUUID();
    if (typeof message !== 'string' || !message.trim() || message.length > 20000) {
      return NextResponse.json({ error: 'message debe ser texto de hasta 20000 caracteres' }, { status: 400 });
    }
    if (context?.content !== undefined && (typeof context.content !== 'string' || context.content.length > 100000)) {
      return NextResponse.json({ error: 'context.content debe ser texto de hasta 100000 caracteres' }, { status: 400 });
    }

    let enhancedMessage = message;
    if (context?.content) {
      enhancedMessage = `CONTEXTO DEL PROYECTO (${context.source || 'cme'}, estrategia ${context.strategy || 'auto'}):\n${context.content}\n\nSOLICITUD DEL USUARIO:\n${message}`;
    }

    const ceo = await createCEOOrchestrator();
    const result = await withToolExecutionIdentity(
      { requesterId: user.id, requestId },
      () => ceo.processRequest({
        userMessage: enhancedMessage,
        sessionId,
        context: projectId ? `project:${projectId}` : 'general',
      }),
    );

    // Persistir solo en proyectos cuya propiedad ya se ha comprobado.
    // La tabla messages no contiene user_id ni metadata.
    if (projectId) {
      const { error: persistError } = await serviceClient.from('messages').insert([
        { project_id: projectId, session_id: sessionId, role: 'user', content: message },
        { project_id: projectId, session_id: sessionId, role: 'assistant', content: result.response },
      ]);
      if (persistError) {
        // best-effort: el fallo de historial no invalida la respuesta del agente.
      }
    }

    return NextResponse.json({
      requestId,
      success: result.success,
      status: result.success ? 'completed' : 'error',
      response: result.response,
      conversationId: sessionId,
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
