import { describe, expect, it, vi } from 'vitest';
import {
  guardToolSet,
  ToolAuthorizationError,
  withToolExecutionIdentity,
  type ToolAuthorizationRequest,
} from './ToolAuthorizationBroker';

describe('ToolAuthorizationBroker', () => {
  const identity = {
    requesterId: 'user-authenticated-1',
    requestId: '11111111-1111-4111-8111-111111111111',
  };
  const makeTools = () => ({
    readFile: {
      description: 'Read a file',
      execute: vi.fn(async ({ path }: { path: string }) => ({ path, content: 'ok' })),
    },
  });
  const descriptors = {
    readFile: {
      action: 'github.read_file',
      risk: 'low' as const,
      resource: (args: unknown) => `repo-file:${(args as { path: string }).path}`,
    },
  };

  it('denies by default without authenticated request context', async () => {
    const tools = makeTools();
    const guarded = guardToolSet('agent:github-specialist', tools, descriptors);

    await expect(guarded.readFile.execute({ path: 'src/private.ts' }))
      .rejects.toBeInstanceOf(ToolAuthorizationError);

    expect(tools.readFile.execute).not.toHaveBeenCalled();
  });

  it('binds authorization to authenticated requester, request, executor and resource', async () => {
    const tools = makeTools();
    let received: ToolAuthorizationRequest | undefined;
    const guarded = guardToolSet(
      'agent:github-specialist',
      tools,
      descriptors,
      (request) => {
        received = request;
        return { allowed: true, reason: 'Test policy approval' };
      },
    );

    await withToolExecutionIdentity(identity, () =>
      guarded.readFile.execute({ path: 'src/index.ts' }),
    );

    expect(received).toEqual({
      actor: 'agent:github-specialist',
      requesterId: identity.requesterId,
      requestId: identity.requestId,
      tool: 'readFile',
      action: 'github.read_file',
      resource: 'repo-file:src/index.ts',
      risk: 'low',
    });
    expect(tools.readFile.execute).toHaveBeenCalledOnce();
  });

  it('fails closed when the policy service throws', async () => {
    const tools = makeTools();
    const guarded = guardToolSet(
      'agent:github-specialist',
      tools,
      descriptors,
      () => { throw new Error('policy unavailable'); },
    );

    await expect(withToolExecutionIdentity(identity, () =>
      guarded.readFile.execute({ path: 'src/index.ts' }),
    )).rejects.toThrow('denegación por seguridad');
    expect(tools.readFile.execute).not.toHaveBeenCalled();
  });

  it('denies when the resource resolver returns an empty identifier', async () => {
    const tools = makeTools();
    const guarded = guardToolSet('agent:test', tools, {
      readFile: {
        action: 'github.read_file',
        risk: 'low',
        resource: () => '   ',
      },
    });

    await expect(withToolExecutionIdentity(identity, () =>
      guarded.readFile.execute({ path: 'src/index.ts' }),
    )).rejects.toThrow('No se pudo determinar el recurso');
    expect(tools.readFile.execute).not.toHaveBeenCalled();
  });

  it('rejects executable tools without an authorization descriptor', () => {
    expect(() => guardToolSet('agent:test', makeTools(), {}))
      .toThrow('Missing authorization descriptor');
  });
});
