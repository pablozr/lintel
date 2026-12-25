import { expect, it } from 'vitest';
import { GhIssues, type GhResult } from './gh-issues';

function gh(result: Partial<GhResult>) {
  const calls: { args: string[]; input?: string }[] = [];
  const issues = new GhIssues(async (args, input) => {
    calls.push({ args, input });
    return { code: 0, stdout: '', stderr: '', ...result };
  });
  return { calls, issues };
}

it('cria com o corpo pela entrada padrão, a mãe e as dependências', async () => {
  const { calls, issues } = gh({ stdout: 'https://github.com/a/b/issues/7\n' });
  expect(await issues.create('a/b', { title: '-w "oi"', body: 'corpo', parent: 'u1', blockedBy: ['u2', 'u3'] })).toBe('https://github.com/a/b/issues/7');
  expect(calls).toEqual([
    { args: ['issue', 'create', '-R', 'a/b', '--title=-w "oi"', '--body-file', '-', '--parent', 'u1', '--blocked-by', 'u2', '--blocked-by', 'u3'], input: 'corpo' },
  ]);
});

it('atualiza só o que mudou', async () => {
  const { calls, issues } = gh({});
  await issues.update('u7', { block: ['u2'], unblock: ['u3'] });
  expect(calls[0]?.args).toEqual(['issue', 'edit', 'u7', '--add-blocked-by', 'u2', '--remove-blocked-by', 'u3']);
});

it('recusa quando não daria para conferir todas as issues', async () => {
  await expect(gh({ stdout: '{"total":10000,"issues":[]}' }).issues.list('a/b', 'm')).rejects.toThrow(/issues demais/);
});

it.each([
  [{ code: 'ENOENT' }, /não foi encontrado/],
  [{ code: 4 }, /não está logado/],
  [{ code: 1, stderr: 'unknown flag: --parent' }, /antigo/],
  [{ code: 1, stderr: "GraphQL: Could not resolve to a Repository with the name 'a/b'." }, /não tem acesso/],
  [{ code: 1, stderr: 'HTTP 403: rate limit\nmais' }, /O GitHub recusou: HTTP 403: rate limit$/],
])('explica a falha %o', async (result, message) => {
  await expect(gh(result).issues.repository('a/b')).rejects.toThrow(message);
});
