/**
 * Puerta de autorización previa a la delegación.
 *
 * Esta primera política es deliberadamente conservadora:
 * - Los especialistas sin herramientas externas pueden producir análisis/texto.
 * - Los especialistas con herramientas capaces de cambiar sistemas externos
 *   permanecen bloqueados hasta disponer de autorización por herramienta.
 *
 * No es todavía AMA-G completo: no gestiona identidades, aprobaciones persistidas
 * ni permisos granulares por recurso. Su función es impedir ejecuciones no
 * autorizadas desde el orquestador actual.
 */

import type { AllowedSpecialist } from './TaskPlanValidator';

export type ExecutionCapability = 'model_analysis' | 'external_tools';

export interface SpecialistAuthorizationRequest {
  specialist: AllowedSpecialist;
  task: string;
}

export interface AuthorizationDecision {
  allowed: boolean;
  capability: ExecutionCapability;
  requiresHumanApproval: boolean;
  reason: string;
}

const CAPABILITIES: Record<AllowedSpecialist, ExecutionCapability> = {
  github: 'external_tools',
  vercel: 'external_tools',
  mcp: 'model_analysis',
  logic: 'model_analysis',
  pro_validator: 'model_analysis',
  molbot_specialist: 'model_analysis',
  nocode_specialist: 'model_analysis',
};

/**
 * Decisión fail-closed: las capacidades con herramientas externas se deniegan
 * hasta que exista una política específica por herramienta y recurso.
 *
 * No existe un flag de configuración para desactivar este bloqueo.
 */
export function authorizeSpecialistTask(
  request: SpecialistAuthorizationRequest,
): AuthorizationDecision {
  const capability = CAPABILITIES[request.specialist];

  if (capability === 'external_tools') {
    return {
      allowed: false,
      capability,
      requiresHumanApproval: true,
      reason:
        'Especialista bloqueado: sus herramientas pueden modificar sistemas externos. Requiere AMA-G con autorización previa por herramienta y recurso.',
    };
  }

  return {
    allowed: true,
    capability,
    requiresHumanApproval: false,
    reason:
      'Permitido como generación/análisis sin herramientas externas. La respuesta del modelo no constituye verificación técnica.',
  };
}
