import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetUser, mockMaybeSingle, mockInitialize, mockSearch, mockCmeConstructor } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockMaybeSingle: vi.fn(),
  mockInitialize: vi.fn(),
  mockSearch: vi.fn(),
  mockCmeConstructor: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({ maybeSingle: mockMaybeSingle })),
        })),
      })),
    })),
  })),
}));

vi.mock('@/agent/core/EnhancedContextMemory', () => ({
  EnhancedContextMemoryEngine: class {
    constructor(...args: unknown[]) {
      mockCmeConstructor(...args);
    }
    initializeProject = mockInitialize;
    search = mockSearch;
  },
}));

import { POST } from './route';

const projectId = '11111111-1111-4111-8111-111111111111';

function makeRequest(body: Record<string, unknown>, token = 'valid-token') {
  return new NextRequest('http://localhost/api/agent/memory', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/agent/memory ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInitialize.mockResolvedValue(undefined);
    mockSearch.mockResolvedValue([]);
    mockMaybeSingle.mockResolvedValue({ data: { id: projectId }, error: null });
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'owner-1', app_metadata: { role: 'admin' } } },
      error: null,
    });
  });

  it('rejects unauthenticated requests', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await POST(makeRequest({ projectId }));
    expect(response.status).toBe(401);
    expect(mockInitialize).not.toHaveBeenCalled();
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it('does not load memory for a project owned by another user', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    const response = await POST(makeRequest({ projectId, query: 'secret' }));
    expect(response.status).toBe(404);
    expect(mockInitialize).not.toHaveBeenCalled();
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it('loads and searches memory only after ownership is verified', async () => {
    const response = await POST(makeRequest({ projectId, query: 'architecture', limit: 500 }));
    expect(response.status).toBe(200);
    expect(mockInitialize).toHaveBeenCalledWith(projectId);
    expect(mockSearch).toHaveBeenCalledWith(projectId, 'architecture', 50);
  });
});
