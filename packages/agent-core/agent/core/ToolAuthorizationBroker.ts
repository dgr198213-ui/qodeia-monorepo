/**
 * Barrera de autorización en el límite de ejecución de herramientas.
 *
 * Cada herramienta ejecutable debe declarar acción, riesgo y recurso.
 * Sin un proveedor de políticas explícito, o si este falla, la llamada se deniega.
 * No implementa persistencia de aprobaciones ni sustituye AMA-G.
 */

export type ToolRisk = 'low' | 'medium' | 'high' | 'critical';

export interface ToolAuthorizationRequest {
  actor: string;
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

const denyByDefault: ToolAuthorizationPolicy = () => ({
  allowed: false,
  reason: 'No existe una política AMA-G conectada con autorización previa verificable.',
});

/**
 * Envuelve cada execute sin alterar su esquema. El descriptor es código confiable,
 * no puede ser suministrado ni modificado por el modelo.
 */
export function guardToolSet<T extends object>(
  actor: string,
  tools: T & { [K in keyof T]: ExecutableTool },
  descriptors: Partial<Record<keyof T, ToolDescriptor>>,
  policy: ToolAuthorizationPolicy = denyByDefault,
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
              tool: String(name),
              action: descriptor.action || 'unresolved',
              resource,
              risk: descriptor.risk,
            },
            'Identidad o acción no válida; denegación por seguridad.',
          );
        }

        const request: ToolAuthorizationRequest = {
          actor,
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
            'El servicio de políticas no está disponible; denegación por seguridad.',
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
