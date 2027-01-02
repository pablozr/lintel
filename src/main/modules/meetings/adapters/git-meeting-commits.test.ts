import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitMeetingCommits } from './git-meeting-commits';

const quiet = { check: async () => undefined };

const repo = vi.hoisted(() => ({ stage: vi.fn(), commitStaged: vi.fn() }));
vi.mock('../../../platform/git', async (original) => ({
  ...(await original<typeof import('../../../platform/git')>()),
  GitRepo: class {
    constructor(private readonly dir: string) {}
    hasChanges = async () => true;
    underway = async () => null;
    head = async () => 'h';
    staged = async () => new Map();
    restoreStaged = async () => undefined;
    stage = (paths: string[]) => repo.stage(this.dir, paths);
    commitStaged = (message: string, paths: string[]) => repo.commitStaged(this.dir, message, paths);
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  for (const fn of Object.values(repo)) fn.mockReset().mockResolvedValue('h');
});
afterEach(() => vi.useRealTimers());

const never = () => new Promise<void>(() => undefined);

it('o git que não responde vira erro, e o commit seguinte ainda é tentado', async () => {
  const git = new GitMeetingCommits(quiet);
  repo.stage.mockImplementationOnce(never);
  const stuck = expect(git.commit('p', ['a'], 'grava a')).rejects.toThrow('O git não respondeu em 30 s');
  const next = git.commit('p', ['a'], 'transcreve a');
  await vi.advanceTimersByTimeAsync(29_000);
  expect(repo.stage).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1_000);
  await stuck;
  await next;
  expect(repo.commitStaged.mock.calls).toEqual([['p', 'transcreve a', ['a']]]);
  expect(vi.getTimerCount()).toBe(0);
});

it('o limite conta desde o pedido: preso atrás de outro, ninguém espera mais de 30 s', async () => {
  const git = new GitMeetingCommits(quiet);
  repo.stage.mockImplementation(never);
  const results = Promise.allSettled([git.commit('p', ['a'], 'grava a'), git.commit('p', ['a'], 'transcreve a'), git.commit('p', ['b'], 'grava b')]);
  let settled = false;
  void results.then(() => (settled = true));
  await vi.advanceTimersByTimeAsync(30_000);
  expect(settled).toBe(true);
  expect((await results).map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
});

it('o commit que cansou de esperar ainda é feito na vez dele, em série', async () => {
  const git = new GitMeetingCommits(quiet);
  const release: (() => void)[] = [];
  repo.stage.mockImplementationOnce(never);
  repo.commitStaged.mockImplementation(() => new Promise<void>((done) => release.push(done)));
  const all = Promise.allSettled(['grava a', 'transcreve a', 'grava b'].map((message) => git.commit('p', ['a'], message)));
  await vi.advanceTimersByTimeAsync(30_000);
  await all;
  expect(repo.commitStaged.mock.calls.map(([, message]) => message)).toEqual(['transcreve a']);
  release[0]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(repo.commitStaged.mock.calls.map(([, message]) => message)).toEqual(['transcreve a', 'grava b']);
  release[1]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('no mesmo projeto, um commit por vez e na ordem; outro projeto não espera', async () => {
  const git = new GitMeetingCommits(quiet);
  let release!: () => void;
  repo.commitStaged.mockImplementationOnce(() => new Promise<void>((done) => (release = done)));
  const first = git.commit('p', ['a'], 'grava a');
  const second = git.commit('p', ['a'], 'transcreve a');
  await git.commit('outro', ['b'], 'grava b');
  expect(repo.stage.mock.calls.map(([dir]) => dir)).toEqual(['p', 'outro']);
  release();
  await Promise.all([first, second]);
  expect(repo.commitStaged.mock.calls.map(([, message]) => message)).toEqual(['grava a', 'grava b', 'transcreve a']);
});

it('um commit que falha não impede o seguinte', async () => {
  const git = new GitMeetingCommits(quiet);
  repo.stage.mockRejectedValueOnce(new Error('index.lock'));
  await expect(git.commit('p', ['a'], 'grava a')).rejects.toThrow('index.lock');
  await expect(git.commit('p', ['a'], 'transcreve a')).resolves.toBeUndefined();
});
