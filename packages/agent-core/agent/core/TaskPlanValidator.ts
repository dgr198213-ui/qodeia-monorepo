/**
 * Validador determinista del plan de delegación del orquestador.
 *
 * El modelo propone un plan; este módulo valida su estructura antes de que
 * cualquier especialista pueda ejecutarlo. No autoriza operaciones externas.
 */

export const ALLOWED_SPECIALISTS = [
  'github',
  'vercel',
  'mcp',
  'logic',
  'pro_validator',
  'molbot_specialist',
  'nocode_specialist',
] as const;

export type AllowedSpecialist = (typeof ALLOWED_SPECIALISTS)[number];

export interface SpecialistTaskPlanItem {
  specialist: AllowedSpecialist;
  task: string;
}

const MAX_TASKS = 8;
const MAX_TASK_LENGTH = 4_000;
const allowedSpecialists = new Set<string>(ALLOWED_SPECIALISTS);

export class TaskPlanValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskPlanValidationError';
  }
}

/**
 * Extrae y valida un único array JSON de tareas.
 * Un array vacío solo es válido si el modelo lo ha devuelto explícitamente.
 */
export function parseSpecialistPlan(modelOutput: string): SpecialistTaskPlanItem[] {
  const start = modelOutput.indexOf('[');
  const end = modelOutput.lastIndexOf(']');

  if (start < 0 || end < start) {
    throw new TaskPlanValidationError('La respuesta del planificador no contiene un array JSON.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(modelOutput.slice(start, end + 1));
  } catch {
    throw new TaskPlanValidationError('El plan de delegación contiene JSON inválido.');
  }

  if (!Array.isArray(parsed)) {
    throw new TaskPlanValidationError('El plan de delegación debe ser un array.');
  }

  if (parsed.length > MAX_TASKS) {
    throw new TaskPlanValidationError(`El plan supera el máximo de ${MAX_TASKS} tareas.`);
  }

  return parsed.map((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new TaskPlanValidationError(`La tarea ${index + 1} no es un objeto válido.`);
    }

    const record = item as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length !== 2 || !keys.includes('specialist') || !keys.includes('task')) {
      throw new TaskPlanValidationError(
        `La tarea ${index + 1} debe contener únicamente specialist y task.`,
      );
    }

    if (typeof record.specialist !== 'string' || !allowedSpecialists.has(record.specialist)) {
      throw new TaskPlanValidationError(
        `La tarea ${index + 1} solicita un especialista no permitido.`,
      );
    }

    if (
      typeof record.task !== 'string' ||
      record.task.trim().length === 0 ||
      record.task.length > MAX_TASK_LENGTH
    ) {
      throw new TaskPlanValidationError(
        `La descripción de la tarea ${index + 1} está vacía o supera ${MAX_TASK_LENGTH} caracteres.`,
      );
    }

    return {
      specialist: record.specialist as AllowedSpecialist,
      task: record.task.trim(),
    };
  });
}
