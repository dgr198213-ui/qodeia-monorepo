import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, serviceClient } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await requireAdmin(request);
    if (authError) return authError;

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const appUrl = process.env.NEXT_PUBLIC_URL;
    if (!clientId || !appUrl) {
      return NextResponse.json({ error: 'OAuth no está configurado en el servidor' }, { status: 503 });
    }

    const state = randomUUID();
    const now = Date.now();
    const { error: stateError } = await serviceClient.from('agent_state').insert({
      key: `oauth_state_${state}`,
      value: {
        user_id: user.id,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + 10 * 60 * 1000).toISOString(),
      },
      updated_at: new Date(now).toISOString(),
    });

    if (stateError) {
      return NextResponse.json({ error: 'No se pudo crear el estado OAuth' }, { status: 500 });
    }

    const redirectUri = new URL('/api/mcp/auth/callback', appUrl).toString();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'consent',
    });

    return NextResponse.json({
      auth_url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
      expires_in: 600,
    });
  } catch (error) {
    console.error('Error en OAuth init:', error);
    return NextResponse.json({ error: 'Error al iniciar autenticación' }, { status: 500 });
  }
}
