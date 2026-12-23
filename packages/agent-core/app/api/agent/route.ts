/**
 * API Route Principal - QodeIA Multi-Agent Orchestrator
 * Endpoint: POST /api/agent
 * 
 * Integra el nuevo CEOOrchestrator con el sistema de autenticación y contexto existente.
 */

import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withToolExecutionIdentity } from '@/agent/core/ToolAuthorizationBroker';
import { createCEOOrchestrator } from '@/agent/core/CEOOrchestrator';
import { verifyProjectOwnership } from '@/lib/projectAccess';
import { logger } from '@/lib/logger';
import { requireAdmin, serviceClient } from '@/lib/auth';

// Configuración de timeouts
const CONFIG = {
  MAX_EXECUTION_TIME: 55000, // 55s
};

/**
 * Endpoint principal del agente
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  let ceo: any = null;

  try {
    // 1. Verificar autorización de administrador
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    // 2. Parsear body
    const body = await request.json();
    const { message, projectId, context: editorContext } = body;
    if (projectId !== undefined && projectId !== null) {
      const access = await verifyProjectOwnership(projectId, user.id);
      if (access.ok === false) return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const sessionId = typeof body.sessionId === 'string' && body.sessionId.length <= 200
      ? body.sessionId
      : user.id;
    const requestId = typeof body.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
      ? body.requestId
      : randomUUID();

    if (typeof message !== 'string' || !message.trim() || message.length > 20000) {
      return NextResponse.json({ error: 'message debe ser texto de hasta 20000 caracteres' }, { status: 400 });
    }
    if (editorContext !== undefined && editorContext !== null) {
      if (typeof editorContext !== 'object' || Array.isArray(editorContext) ||
          (editorContext.code !== undefined && (typeof editorContext.code !== 'string' || editorContext.code.length > 100000))) {
        return NextResponse.json({ error: 'contexto del editor inválido o demasiado grande' }, { status: 400 });
      }
    }

    logger.info('CEO Orchestrator request received', 'agent_execution', { userId: user.id });

    // 3. Inicializar el Orquestador CEO (Multi-LLM: Groq, DeepSeek, Gemini, Mistral)
    ceo = await createCEOOrchestrator();

    // 4. Enriquecer mensaje con contexto si existe
    let enhancedMessage = message;
    if (editorContext) {
      enhancedMessage = `
CONTEXTO DEL EDITOR:
Lenguaje: ${editorContext.language}
Código:
\`\`\`${editorContext.language}
${editorContext.code}
\`\`\`

SOLICITUD DEL USUARIO:
${message}`;
    }

    // 5. Procesar la solicitud con el sistema multi-agente
    const result = await withToolExecutionIdentity(
      { requesterId: user.id, requestId },
      () => ceo.processRequest({
        userMessage: enhancedMessage,
        sessionId: sessionId || user.id,
        context: projectId ? `project:${projectId}` : 'general'
      }),
    );

    const duration = Date.now() - startTime;

    // 6. Persistir historial solo dentro de un proyecto cuya propiedad se verificó.
    // El esquema messages no tiene user_id ni metadata; usar solo columnas reales.
    if (projectId) {
      const { error: dbError } = await serviceClient.from('messages').insert([
        { project_id: projectId, session_id: sessionId, role: 'user', content: message },
        { project_id: projectId, session_id: sessionId, role: 'assistant', content: result.response },
      ]);
      if (dbError) logger.error('Error persisting messages', dbError as Error, 'database');
    }

    // 7. Retornar respuesta
    return NextResponse.json({
      requestId,
      success: result.success,
      response: result.response,
      delegatedTasks: result.delegatedTasks,
      metadata: {
        duration,
        totalExecutionTime: result.totalExecutionTime,
        timestamp: new Date().toISOString(),
      }
    });

  } catch (error: any) {
    logger.error('CEO Orchestrator execution failed', error as Error, 'agent_execution');
    return NextResponse.json(
      { success: false, error: error.message || 'Error interno' },
      { status: 500 }
    );
  } finally {
    if (ceo) await ceo.cleanup();
  }
}

export const runtime = 'nodejs';
export const maxDuration = 60;
