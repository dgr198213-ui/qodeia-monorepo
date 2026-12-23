import { z } from 'zod';
import { guardToolSet } from '../core/ToolAuthorizationBroker';

/**
 * Herramientas de GitHub para el agente.
 * La ejecución queda denegada por defecto hasta conectar AMA-G.
 */
const rawGitHubTools = {
  getFile: {
    description: 'Lee el contenido de un archivo en el repositorio.',
    parameters: z.object({
      path: z.string().describe('Ruta del archivo'),
    }),
    execute: async ({ path }: { path: string }) => {
      // Implementación real usaría la API de GitHub.
      return { success: true, path, content: `Contenido de ${path} (Simulado)` };
    },
  },
};

export const githubTools = guardToolSet(
  'agent:github-specialist',
  rawGitHubTools,
  {
    getFile: {
      action: 'github.read_file',
      risk: 'low',
      resource: (args) => {
        const path = (args as { path?: unknown })?.path;
        return typeof path === 'string' ? `github:file:${path}` : 'github:file:unresolved';
      },
    },
  },
);
