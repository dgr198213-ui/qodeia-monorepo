import { NextRequest, NextResponse } from 'next/server';
import { serviceClient } from '@/lib/auth';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');

  if (!code || !state || !UUID_PATTERN.test(state)) {
    return new NextResponse('Missing or invalid OAuth parameters', { status: 400 });
  }

  try {
    // Consume state atomically: valid for 10 minutes and usable only once.
    const { data: stateData, error: stateError } = await serviceClient.rpc(
      'consume_mcp_oauth_state',
      { p_state: state },
    );

    if (stateError || !stateData || typeof stateData.user_id !== 'string' || !UUID_PATTERN.test(stateData.user_id)) {
      return new NextResponse('Invalid, expired or already used OAuth state', { status: 403 });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const appUrl = process.env.NEXT_PUBLIC_URL;
    if (!clientId || !clientSecret || !appUrl) {
      return new NextResponse('OAuth server configuration is incomplete', { status: 503 });
    }

    const redirectUri = new URL('/api/mcp/auth/callback', appUrl).toString();
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      cache: 'no-store',
    });

    if (!tokenResponse.ok) {
      return new NextResponse('OAuth token exchange failed', { status: 502 });
    }

    const tokens = await tokenResponse.json();
    if (typeof tokens.access_token !== 'string' || !tokens.access_token) {
      return new NextResponse('OAuth provider returned no access token', { status: 502 });
    }

    const notebooklmCookie = await extractNotebookLMCookie(tokens.access_token);
    const targetOrigin = new URL(appUrl).origin;
    const cookieLiteral = JSON.stringify(notebooklmCookie).replace(/</g, '\\u003c');
    const originLiteral = JSON.stringify(targetOrigin);

    const html = `<!DOCTYPE html>
<html>
  <head><meta name="referrer" content="no-referrer"></head>
  <body>
    <script>
      if (window.opener) {
        window.opener.postMessage(
          { type: 'mcp-auth-success', cookie: ${cookieLiteral} },
          ${originLiteral}
        );
      }
      window.close();
    </script>
    <p>Autenticación completada. Puedes cerrar esta ventana.</p>
  </body>
</html>`;

    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      },
    });
  } catch (error) {
    console.error('Error en OAuth callback:', error);
    return new NextResponse('Authentication failed', { status: 500 });
  }
}

async function extractNotebookLMCookie(accessToken: string): Promise<string> {
  const response = await fetch('https://notebooklm.google.com/api/session', {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (!response.ok) throw new Error('No se pudo obtener la sesión de NotebookLM');

  const setCookie = response.headers.get('set-cookie');
  const cookieMatch = setCookie?.match(/SIDCC=([^;]+)/);
  if (!cookieMatch?.[1]) throw new Error('NotebookLM no devolvió la cookie esperada');
  return cookieMatch[1];
}
