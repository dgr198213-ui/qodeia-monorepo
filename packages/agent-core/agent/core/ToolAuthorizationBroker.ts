/**
 * Barrera de autorización previa a la ejecución de herramientas.
 * La identidad de la persona solicitante se propaga por petición con
 * AsyncLocalStorage; nunca se acepta desde argumentos generados por el modelo.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { authorizeAmaGTool } from './AmaGApprovalService';

export type ToolRisk = 'low' | 'medium' | 'high' | 'critical';

export interface ToolExecutionIdentity {
  requesterId: string;
  requestId: string;
}

const executionIdentity = new AsyncLocalStorage<ToolExecutionIdentity>();

export function withToolExecutionIdentity<T>(
  identity: ToolExecutionIdentity,
  callback: () => T,
): T {
  if (!identity.requesterId.trim() || !identity.requestId.trim()) {
    throw new Error('Tool execution identity is incomplete');
  }
  return executionIdentity.run(identity, callback);
}

export interface ToolAuthorizationRequest {
  actor: string;
  requesterId: string;
  requestId: string;
  tool: string;
  action: string;
  resource: string;
  risk: ToolRisk;
}

export interface ToolAuthorizationDecision {
  allowed: boolean;
  reason: string;
}

export type ToolAuthorizationPolicy = (
  request: ToolAuthorizationRequest,
) => Promise<ToolAuthorizationDecision> | ToolAuthorizationDecision;

export interface ToolDescriptor {
  action: string;
  risk: ToolRisk;
  resource: (args: unknown) => string;
}

type ExecutableTool = {
  execute?: (args: any, options: any) => any;
};

export class ToolAuthorizationError extends Error {
  constructor(
    public readonly request: ToolAuthorizationRequest,
    public readonly reason: string,
  ) {
    super(`BLOCKED: ${request.tool} / ${request.action}: ${reason}`);
    this.name = 'ToolAuthorizationError';
  }
}

const persistentAmaGPolicy: ToolAuthorizationPolicy = async (request) =>
  authorizeAmaGTool({
    requesterId: request.requesterId,
    requestId: request.requestId,
    executorId: request.actor,
    toolName: request.tool,
    action: request.action,
    resource: request.resource,
    risk: request.risk,
  });

/**
 * El actor (especialista) y el descriptor proceden del código confiable.
 * requesterId/requestId proceden del contexto autenticado de la petición.
 * Sin contexto de petición, todas las herramientas quedan bloqueadas.
 */
export function guardToolSet<T extends object>(
  actor: string,
  tools: T & { [K in keyof T]: ExecutableTool },
  descriptors: Partial<Record<keyof T, ToolDescriptor>>,
  policy: ToolAuthorizationPolicy = persistentAmaGPolicy,
): T {
  const guarded = { ...tools } as T;

  for (const name of Object.keys(tools) as Array<keyof T>) {
    const original = tools[name] as ExecutableTool;
    if (typeof original.execute !== 'function') continue;

    const descriptor = descriptors[name];
    if (!descriptor) {
      throw new Error(`Missing authorization descriptor for tool: ${String(name)}`);
    }

    const execute = original.execute;
    guarded[name] = {
      ...original,
      execute: async (args: unknown, options: any) => {
        const identity = executionIdentity.getStore();
        if (!identity) {
          throw new ToolAuthorizationError(
            {
              actor,
              requesterId: 'unresolved',
              requestId: 'unresolved',
              tool: String(name),
              action: descriptor.action,
              resource: 'unresolved',
              risk: descriptor.risk,
            },
            'No existe contexto de ejecución autenticado; denegación por seguridad.',
          );
        }

        let resource: string;
        try {
          resource = descriptor.resource(args);
          if (typeof resource !== 'string' || resource.trim().length === 0) {
            throw new Error('Empty resource identifier');
          }
        } catch {
          throw new ToolAuthorizationError(
            {
              actor,
              requesterId: identity.requesterId,
              requestId: identity.requestId,
              tool: String(name),
              action: descriptor.action,
              resource: 'unresolved',
              risk: descriptor.risk,
            },
            'No se pudo determinar el recurso; denegación por seguridad.',
          );
        }

        if (!actor.trim() || !descriptor.action.trim()) {
          throw new ToolAuthorizationError(
            {
              actor: actor || 'unresolved',
              requesterId: identity.requesterId,
              requestId: identity.requestId,
              tool: String(name),
              action: descriptor.action || 'unresolved',
              resource,
              risk: descriptor.risk,
            },
            'Identidad de agente o acción no válida; denegación por seguridad.',
          );
        }

        const request: ToolAuthorizationRequest = {
          actor,
          requesterId: identity.requesterId,
          requestId: identity.requestId,
          tool: String(name),
          action: descriptor.action,
          resource,
          risk: descriptor.risk,
        };

        let decision: ToolAuthorizationDecision;
        try {
          decision = await policy(request);
        } catch {
          throw new ToolAuthorizationError(
            request,
            'El servicio AMA-G no está disponible; denegación por seguridad.',
          );
        }

        if (!decision || decision.allowed !== true) {
          throw new ToolAuthorizationError(
            request,
            decision?.reason || 'Acción no autorizada.',
          );
        }

        return execute(args, options);
      },
    } as T[keyof T];
  }

  return guarded;
}
