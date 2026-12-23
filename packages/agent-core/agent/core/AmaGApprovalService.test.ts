import { describe, expect, it } from 'vitest';
import { createAmaGRequestHash, type AmaGAuthorizationInput } from './AmaGApprovalService';

const base: AmaGAuthorizationInput = {
  requesterId: 'user-1',
  requestId: '11111111-1111-4111-8111-111111111111',
  executorId: 'agent:mcp',
  toolName: 'syncSolutionToKnowledgeBase',
  action: 'mcp.sync_solution',
  resource: 'notebooklm:solution:architecture:ADR-7',
  risk: 'high',
};

describe('AmaGApprovalService request binding', () => {
  it('creates a deterministic hash for an identical authorization request', () => {
    expect(createAmaGRequestHash(base)).toBe(createAmaGRequestHash({ ...base }));
  });

  it.each([
    ['requesterId', 'user-2'],
    ['requestId', '22222222-2222-4222-8222-222222222222'],
    ['executorId', 'agent:other'],
    ['toolName', 'otherTool'],
    ['action', 'mcp.other_action'],
    ['resource', 'notebooklm:solution:other'],
    ['risk', 'critical'],
  ] as const)('binds the approval hash to %s', (field, value) => {
    const changed = { ...base, [field]: value } as AmaGAuthorizationInput;
    expect(createAmaGRequestHash(changed)).not.toBe(createAmaGRequestHash(base));
  });
});
