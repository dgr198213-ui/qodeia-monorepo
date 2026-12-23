import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetUser, mockFrom, mockUpsert } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockUpsert: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

import { POST as syncKnowledgePost } from './sync/route';
import { POST as syncSolutionPost } from '../agent/sync-solution/route';

function makeRequest(path: string, body: Record<string, unknown>, token?: string) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('aislamiento de propietario en rutas de sincronización', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({ upsert: mockUpsert });
    mockUpsert.mockResolvedValue({ error: null });
  });

  it('rechaza la sincronización MCP sin autenticación', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await syncKnowledgePost(
      makeRequest('/api/mcp/sync', { server: 'docs', file_path: 'a.md' }),
    );
    expect(response.status).toBe(401);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('vincula el upsert MCP al usuario autenticado y no al user_id del body', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });

    const response = await syncKnowledgePost(
      makeRequest('/api/mcp/sync', {
        server: 'docs',
        file_path: 'manual/a.md',
        user_id: 'attacker-2',
      }, 'valid-token'),
    );

    expect(response.status).toBe(200);
    expect(mockFrom).toHaveBeenCalledWith('kb_sources');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'owner-1' }),
      { onConflict: 'user_id,server,file_path' },
    );
  });

  it('rechaza la sincronización de soluciones sin autenticación', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await syncSolutionPost(
      makeRequest('/api/agent/sync-solution', { error_signature: 'E-1' }),
    );
    expect(response.status).toBe(401);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('ignora el user_id enviado por el cliente al sincronizar soluciones', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });

    const response = await syncSolutionPost(
      makeRequest('/api/agent/sync-solution', {
        user_id: 'attacker-2',
        error_signature: 'E-1',
        solution_steps: ['step'],
      }, 'valid-token'),
    );

    expect(response.status).toBe(200);
    expect(mockFrom).toHaveBeenCalledWith('agent_solutions');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'owner-1', error_signature: 'E-1' }),
      { onConflict: 'user_id,error_signature' },
    );
  });
});
