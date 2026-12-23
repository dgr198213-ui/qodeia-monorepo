import { z } from 'zod';
import { guardToolSet } from '../core/ToolAuthorizationBroker';

/**
 * Herramientas de Vercel para el agente.
 * La ejecución queda denegada por defecto hasta conectar AMA-G.
 */
const rawVercelTools = {
  getDeploymentStatus: {
    description: 'Obtiene el estado de un despliegue específico en Vercel.',
    parameters: z.object({
      deploymentId: z.string().describe('ID del despliegue'),
    }),
    execute: async ({ deploymentId }: { deploymentId: string }) => {
      // Implementación real usaría la API de Vercel.
      return { success: true, deploymentId, status: 'ready' };
    },
  },
};

export const vercelTools = guardToolSet(
  'agent:vercel-specialist',
  rawVercelTools,
  {
    getDeploymentStatus: {
      action: 'vercel.read_deployment_status',
      risk: 'low',
      resource: (args) => {
        const deploymentId = (args as { deploymentId?: unknown })?.deploymentId;
        return typeof deploymentId === 'string'
          ? `vercel:deployment:${deploymentId}`
          : 'vercel:deployment:unresolved';
      },
    },
  },
);
