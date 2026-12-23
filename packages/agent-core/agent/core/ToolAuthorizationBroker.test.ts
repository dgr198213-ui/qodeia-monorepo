import { describe, expect, it, vi } from 'vitest';
import {
  guardToolSet,
  ToolAuthorizationError,
  type ToolAuthorizationRequest,
} from './ToolAuthorizationBroker';

describe('ToolAuthorizationBroker', () => {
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

  it('denies by default before invoking the underlying tool', async () => {
    const tools = makeTools();
    const guarded = guardToolSet('agent:github-specialist', tools, descriptors);

    await expect(guarded.readFile.execute({ path: 'src/private.ts' }))
      .rejects.toBeInstanceOf(ToolAuthorizationError);

    expect(tools.readFile.execute).not.toHaveBeenCalled();
  });

  it('binds authorization to actor, action, resource and risk before execution', async () => {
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

    await expect(guarded.readFile.execute({ path: 'src/index.ts' }))
      .resolves.toEqual({ path: 'src/index.ts', content: 'ok' });

    expect(received).toEqual({
      actor: 'agent:github-specialist',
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

    await expect(guarded.readFile.execute({ path: 'src/index.ts' }))
      .rejects.toThrow('denegación por seguridad');
    expect(tools.readFile.execute).not.toHaveBeenCalled();
  });

  it('rejects executable tools without an authorization descriptor', () => {
    expect(() => guardToolSet('agent:test', makeTools(), {}))
      .toThrow('Missing authorization descriptor');
  });
});
