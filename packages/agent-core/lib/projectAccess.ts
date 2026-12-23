import { serviceClient } from './auth';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ProjectAccessResult =
  | { ok: true; projectId: string }
  | { ok: false; status: 400 | 404 | 500; error: string };

/**
 * Verify project ownership before any service-role read or write.
 * Never trust projectId merely because the caller is an administrator.
 */
export async function verifyProjectOwnership(
  projectId: unknown,
  userId: string,
): Promise<ProjectAccessResult> {
  if (typeof projectId !== 'string' || !UUID_PATTERN.test(projectId)) {
    return { ok: false, status: 400, error: 'projectId debe ser un UUID válido' };
  }

  const { data, error } = await serviceClient
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, error: 'No se pudo verificar la propiedad del proyecto' };
  }
  if (!data) {
    return { ok: false, status: 404, error: 'Proyecto no encontrado o no pertenece al usuario' };
  }

  return { ok: true, projectId };
}
