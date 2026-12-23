import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockMaybeSingle, mockFrom } = vi.hoisted(() => ({
  mockMaybeSingle: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('./auth', () => ({
  serviceClient: {
    from: mockFrom,
  },
}));

import { verifyProjectOwnership } from './projectAccess';

const projectId = '11111111-1111-4111-8111-111111111111';

describe('verifyProjectOwnership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({ maybeSingle: mockMaybeSingle })),
        })),
      })),
    });
  });

  it('rejects invalid project identifiers before querying the database', async () => {
    const result = await verifyProjectOwnership('not-a-uuid', 'user-1');
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: 'projectId debe ser un UUID válido',
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('returns not-found when the project is not owned by the requester', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    const result = await verifyProjectOwnership(projectId, 'user-1');
    expect(result).toMatchObject({ ok: false, status: 404 });
  });

  it('fails closed when the ownership query fails', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'database unavailable' } });
    const result = await verifyProjectOwnership(projectId, 'user-1');
    expect(result).toMatchObject({ ok: false, status: 500 });
  });

  it('allows access only when the project belongs to the requester', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { id: projectId }, error: null });
    const result = await verifyProjectOwnership(projectId, 'user-1');
    expect(result).toEqual({ ok: true, projectId });
    expect(mockFrom).toHaveBeenCalledWith('projects');
  });
});
