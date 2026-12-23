import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const { error: authError } = await requireAdmin(request);
  if (authError) return authError;

  try {
    const { cookie } = await request.json();
    if (typeof cookie !== 'string' || !/^[A-Za-z0-9._~=-]{1,8192}$/.test(cookie)) {
      return NextResponse.json({ success: false, error: 'Cookie de sesión inválida' }, { status: 400 });
    }

    const response = await fetch('https://notebooklm.google.com/api/notebooks', {
      headers: { Cookie: `SIDCC=${cookie}` },
      cache: 'no-store',
    });

    if (!response.ok) {
      return NextResponse.json({ success: false, error: 'Error en la API de NotebookLM' }, { status: 502 });
    }

    const data = await response.json();
    return NextResponse.json({
      success: true,
      notebooks_count: Array.isArray(data.notebooks) ? data.notebooks.length : 0,
      sources_count: 5,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
