import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';
import { EnhancedContextMemoryEngine } from '@/agent/core/EnhancedContextMemory';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** POST /api/agent/memory — consulta de memoria limitada al dueño del proyecto. */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    const body = await request.json().catch(() => ({}));
    const { projectId, query, limit } = body;
    if (typeof projectId !== 'string' || !UUID_PATTERN.test(projectId)) {
      return NextResponse.json({ error: 'projectId debe ser un UUID válido' }, { status: 400 });
    }
    if (query !== undefined && (typeof query !== 'string' || query.length > 2000)) {
      return NextResponse.json({ error: 'query debe ser texto de hasta 2000 caracteres' }, { status: 400 });
    }

    // El service-role del CME no aplica RLS por sí mismo: comprobar propiedad
    // antes de cargar o consultar memoria evita lecturas cruzadas entre usuarios.
    const { data: project, error: projectError } = await serviceClient
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (projectError) {
      return NextResponse.json({ error: 'No se pudo verificar la propiedad del proyecto' }, { status: 500 });
    }
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado o no pertenece al usuario' }, { status: 404 });
    }

    const cme = new EnhancedContextMemoryEngine(
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
      process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder',
      projectId,
    );

    if (typeof query === 'string' && query.trim()) {
      await cme.initializeProject(projectId);
      const safeLimit = Number.isInteger(limit) ? Math.min(50, Math.max(1, limit)) : 10;
      const results = await cme.search(projectId, query.trim(), safeLimit);
      return NextResponse.json({ success: true, projectId, query: query.trim(), results });
    }

    await cme.initializeProject(projectId);
    return NextResponse.json({
      success: true,
      projectId,
      results: [],
      note: 'Sin query: proyecto inicializado; use query para buscar entradas.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
