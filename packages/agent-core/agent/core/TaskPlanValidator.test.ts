import { describe, expect, it } from 'vitest';
import {
  parseSpecialistPlan,
  TaskPlanValidationError,
} from './TaskPlanValidator';

describe('parseSpecialistPlan', () => {
  it('acepta un plan JSON válido', () => {
    expect(parseSpecialistPlan('[{"specialist":"github","task":"Revisar el repositorio"}]'))
      .toEqual([{ specialist: 'github', task: 'Revisar el repositorio' }]);
  });

  it('acepta un array vacío explícito', () => {
    expect(parseSpecialistPlan('[]')).toEqual([]);
  });

  it('acepta JSON dentro de un bloque de código', () => {
    expect(parseSpecialistPlan('```json\n[{"specialist":"logic","task":"Validar la fórmula"}]\n```'))
      .toEqual([{ specialist: 'logic', task: 'Validar la fórmula' }]);
  });

  it('rechaza una respuesta sin array JSON', () => {
    expect(() => parseSpecialistPlan('No puedo generar un plan.'))
      .toThrow(TaskPlanValidationError);
  });

  it('rechaza texto adicional alrededor del JSON', () => {
    expect(() => parseSpecialistPlan('Plan propuesto: []'))
      .toThrow(/únicamente un array JSON/);
    expect(() => parseSpecialistPlan('[]\nLa tarea está completada.'))
      .toThrow(/únicamente un array JSON/);
  });


  it('rechaza especialistas desconocidos o fuera de la lista permitida', () => {
    expect(() => parseSpecialistPlan('[{"specialist":"supabase","task":"Modificar datos"}]'))
      .toThrow(/especialista no permitido/);
  });

  it('rechaza tareas incompletas y campos adicionales', () => {
    expect(() => parseSpecialistPlan('[{"specialist":"github","task":""}]'))
      .toThrow(/vacía/);
    expect(() => parseSpecialistPlan('[{"specialist":"github","task":"x","approved":true}]'))
      .toThrow(/únicamente specialist y task/);
  });

  it('rechaza más de ocho tareas', () => {
    const plan = Array.from({ length: 9 }, () => ({
      specialist: 'logic',
      task: 'Comprobar consistencia',
    }));
    expect(() => parseSpecialistPlan(JSON.stringify(plan)))
      .toThrow(/máximo de 8 tareas/);
  });
});
