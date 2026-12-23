import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, serviceClient } from '@/lib/auth';

/**
 * POST /api/agent/sync-solution
 *
 * Incorpora una solución en la base operativa. El propietario siempre se
 * obtiene de la sesión autenticada; el cuerpo no puede suplantar user_id.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const solution = await request.json().catch(() => null);
    if (
      !solution ||
      typeof solution.error_signature !== 'string' ||
      !solution.error_signature.trim()
    ) {
      return NextResponse.json(
        { error: 'Solución inválida: se requiere error_signature' },
        { status: 400 }
      );
    }

    // Ignorar explícitamente cualquier user_id proporcionado por el cliente.
    const solutionData = { ...solution };
    delete solutionData.user_id;
    const { error } = await serviceClient.from('agent_solutions').upsert(
      {
        ...solutionData,
        user_id: user.id,
        synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,error_signature' }
    );

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, syncedAt: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
