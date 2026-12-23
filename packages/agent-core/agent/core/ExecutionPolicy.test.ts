import { describe, expect, it } from 'vitest';
import { authorizeSpecialistTask } from './ExecutionPolicy';

describe('authorizeSpecialistTask', () => {
  it('permite especialistas sin herramientas externas como análisis no verificado', () => {
    const decision = authorizeSpecialistTask({
      specialist: 'logic',
      task: 'Analizar una expresión',
    });

    expect(decision).toMatchObject({
      allowed: true,
      capability: 'model_analysis',
      requiresHumanApproval: false,
    });
  });

  it('bloquea GitHub antes de invocar herramientas externas', () => {
    const decision = authorizeSpecialistTask({
      specialist: 'github',
      task: 'Eliminar un repositorio',
    });

    expect(decision).toMatchObject({
      allowed: false,
      capability: 'external_tools',
      requiresHumanApproval: true,
    });
  });

  it('bloquea Vercel antes de invocar herramientas externas', () => {
    const decision = authorizeSpecialistTask({
      specialist: 'vercel',
      task: 'Desplegar en producción',
    });

    expect(decision.allowed).toBe(false);
    expect(decision.requiresHumanApproval).toBe(true);
  });
});
