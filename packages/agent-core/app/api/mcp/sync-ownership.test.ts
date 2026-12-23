import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetUser, mockFrom, mockUpsert, mockAuthorize } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockUpsert: vi.fn(),
  mockAuthorize: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

vi.mock('@/agent/core/AmaGApprovalService', () => ({
  authorizeAmaGTool: mockAuthorize,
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
    mockAuthorize.mockResolvedValue({ allowed: true, reason: 'test approval' });
  });

  it('rechaza la sincronización MCP sin autenticación', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await syncKnowledgePost(
      makeRequest('/api/mcp/sync', { server: 'docs', file_path: 'a.md' }),
    );
    expect(response.status).toBe(401);
    expect(mockAuthorize).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('vincula el upsert MCP al usuario autenticado y no al user_id del body', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1', app_metadata: { role: 'admin' } } },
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
    expect(mockAuthorize).toHaveBeenCalledWith(expect.objectContaining({
      requesterId: 'owner-1',
      executorId: 'api:mcp-sync',
      action: 'kb_sources.upsert',
      risk: 'medium',
    }));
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
    expect(mockAuthorize).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('ignora el user_id enviado por el cliente al sincronizar soluciones', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1', app_metadata: { role: 'admin' } } },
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
    expect(mockAuthorize).toHaveBeenCalledWith(expect.objectContaining({
      requesterId: 'owner-1',
      executorId: 'api:agent-sync-solution',
      action: 'agent_solutions.upsert',
      risk: 'medium',
    }));
    expect(mockFrom).toHaveBeenCalledWith('agent_solutions');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'owner-1', error_signature: 'E-1' }),
      { onConflict: 'user_id,error_signature' },
    );
  });

  it('no persiste una escritura si AMA-G exige aprobación humana', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1', app_metadata: { role: 'admin' } } },
      error: null,
    });
    mockAuthorize.mockResolvedValue({
      allowed: false,
      reason: 'Aprobación humana pendiente',
    });

    const response = await syncKnowledgePost(
      makeRequest('/api/mcp/sync', {
        server: 'docs',
        file_path: 'manual/a.md',
      }, 'valid-token'),
    );
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.approvalRequired).toBe(true);
    expect(body.requestId).toBeTruthy();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
