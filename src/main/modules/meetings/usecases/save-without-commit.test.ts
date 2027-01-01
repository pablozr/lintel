import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { GitMeetingCommits } from '../adapters/git-meeting-commits';
import { transcriptJson } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { correctEverywhere } from './correct-everywhere';
import { correctLine } from './correct-line';
import { nameSpeakers } from './name-speakers';

/** Com o git de verdade: a mudança foi para o disco, e só o commit falhou. */

const A = '2026-12-17-1430';
const B = '2026-12-18-0900';
const SAVED = /^A mudança foi salva, mas falta registrá-la no histórico do projeto \(git\)\. Para registrar, repita o pedido ou salve algo de novo nesta reunião\. Motivo: /;
let root: string;
let git: SimpleGit;
let deps: MeetingsDeps;

const path = (id: string, file: string) => join(root, 'reunioes', id, file);
const read = (id: string, file: string) => readFileSync(path(id, file), 'utf8');
const status = () => git.raw(['status', '--porcelain', '--untracked-files=all']);
const subjects = async () => (await git.raw(['log', '--format=%s'])).trim().split('\n');
const lock = () => writeFileSync(join(root, '.git/index.lock'), '');
const unlock = () => rmSync(join(root, '.git/index.lock'));
const line = (over = {}) => ({ projectId: 'p', meetingId: A, line: 0, current: 'O çape caiu.', text: 'O SAP caiu.', speaker: 'sistema:0', ...over });
const everywhere = () => ({ projectId: 'p', meetingId: A, term: 'çape', replacement: 'SAP', caseSensitive: false, lines: [{ line: 0, current: 'O çape caiu.' }, { line: 1, current: 'O çape voltou.' }] });
const fileNames = (out: string) => out.split('\0').filter(Boolean).sort();
const names = (id: string) => ({ projectId: 'p', meetingId: id, names: { 'sistema:0': 'Ana' } });

beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  root = mkdtempSync(join(tmpdir(), 'lintel-pendente-'));
  await new GitRepo(root).init({ anonymous: true });
  git = simpleGit(root);
  await git.addConfig('core.autocrlf', 'false');
  for (const id of [A, B]) {
    mkdirSync(join(root, 'reunioes', id), { recursive: true });
    const segments = ['O çape caiu.', 'O çape voltou.'].map((text, i) => ({ startMs: i * 1000, endMs: i * 1000 + 900, speaker: `sistema:${i}`, track: 'sistema' as const, text, words: [] }));
    writeFileSync(path(id, 'transcricao.json'), transcriptJson({ model: 'teste', segments }));
  }
  await git.add('.').commit('base');
  deps = { files: new FsMeetingFiles(), git: new GitMeetingCommits(), projectDir: () => root, voices: new MemoryVoiceStore(), clock: { now: () => new Date(2026, 11, 19) } } as unknown as MeetingsDeps;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

it.each<[string, () => Promise<unknown>]>([
  ['corrigir fala', () => correctLine(deps, line())],
  ['trocar só o falante', () => correctLine(deps, line({ text: 'O çape caiu.', speaker: 'sistema:1' }))],
  ['trocar palavra', () => correctEverywhere(deps, everywhere())],
  ['dar nome a falante', () => nameSpeakers(deps, names(A))],
])('%s: diz que salvou, e o mesmo pedido de novo faz o commit', async (_, save) => {
  lock();
  await expect(save()).rejects.toThrow(SAVED);
  const kept = read(A, 'transcricao.json');
  expect(kept).not.toBe(read(B, 'transcricao.json'));
  // Ainda preso: continua dizendo que salvou, e não que a transcrição mudou.
  await expect(save()).rejects.toThrow(SAVED);
  unlock();
  await save();
  expect(read(A, 'transcricao.json')).toBe(kept);
  expect(await status()).toBe('');
  expect(await subjects()).toHaveLength(2);
});

it('sem commit pendente, o pedido velho continua recusado', async () => {
  await correctLine(deps, line());
  await expect(correctLine(deps, line())).rejects.toThrow('A transcrição mudou');
  lock();
  await expect(correctLine(deps, line({ line: 1, current: 'O çape voltou.', text: 'Voltou.', speaker: 'sistema:1' }))).rejects.toThrow(SAVED);
  unlock();
  await expect(correctLine(deps, line({ text: 'Outra coisa.' }))).rejects.toThrow('A transcrição mudou');
});

it('se nem o arquivo foi gravado, não diz que salvou', async () => {
  const full = new Error('ENOSPC: no space left on device, write');
  const write = vi.spyOn(deps.files, 'writeText').mockRejectedValue(full);
  await expect(correctLine(deps, line())).rejects.toBe(full);
  await expect(nameSpeakers(deps, names(A))).rejects.toBe(full);
  write.mockRestore();
  await correctLine(deps, line());
  expect(await status()).toBe('');
});

const hook = (script: string) => {
  mkdirSync(join(root, '.git/hooks'), { recursive: true });
  writeFileSync(join(root, '.git/hooks/pre-commit'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
};
const inHead = async () => fileNames(await git.raw(['show', '--format=', '--name-only', '-z', 'HEAD']));

it('depois de um merge, o commit de outra reunião não leva o pendente nem os arquivos da pessoa', async () => {
  writeFileSync(path(A, 'antes.md'), 'da pessoa');
  await git.checkoutLocalBranch('outra');
  writeFileSync(join(root, 'texto.md'), 'outra');
  await git.add('texto.md').commit('outra');
  await git.checkout('main');
  await git.raw(['merge', '--no-ff', '--no-commit', 'outra']);
  writeFileSync(path(A, 'notas.md'), 'da pessoa');
  await expect(nameSpeakers(deps, names(A))).rejects.toThrow(/Motivo: Há um merge em andamento.*cancele-o\.$/);
  await git.commit('merge da pessoa');
  writeFileSync(path(A, 'rascunho.md'), 'da pessoa');

  await nameSpeakers(deps, names(B));
  // Uma volta inteira da fila: nada ficou agendado para depois.
  await deps.git.commit(root, [`reunioes/${B}`], 'nada');
  expect((await inHead()).every((file) => file.startsWith(`reunioes/${B}/`))).toBe(true);
  expect((await subjects())[0]).toBe(`reunioes: dá nome aos falantes de ${B}`);
  const left = ['antes.md', 'notas.md', 'rascunho.md', 'transcricao.json', 'transcricao.md'].map((file) => `reunioes/${A}/${file}`);
  expect((await status()).trim().split('\n').map((entry) => entry.trim().slice(entry.trim().indexOf(' ') + 1)).sort()).toEqual(left);

  // A pessoa repete: aí sim.
  await nameSpeakers(deps, names(A));
  expect(await status()).toBe('');
});

it('salvar outra coisa na mesma reunião registra o que ficou pendente, num commit só', async () => {
  lock();
  await expect(correctLine(deps, line())).rejects.toThrow(SAVED);
  unlock();
  await correctLine(deps, line({ line: 1, current: 'O çape voltou.', text: 'Voltou.', speaker: 'sistema:1' }));
  expect(await status()).toBe('');
  expect(await subjects()).toHaveLength(2);
  expect(await deps.git.retry(root, [`reunioes/${A}`])).toBe(false);
});

it('o hook que recusa sem dizer nada vira erro, e o que a pessoa preparou continua preparado', async () => {
  writeFileSync(join(root, 'meu.md'), 'preparado');
  await git.add('meu.md');
  hook('exit 1');
  await expect(correctLine(deps, line())).rejects.toThrow(/Motivo: O commit foi recusado sem explicação/);
  hook('exit 0');
  await correctLine(deps, line());
  expect(await status()).toBe('A  meu.md\n');
});

it('com o git passando de 30 s, repetir funciona e não cria dois commits', async () => {
  // O hook só termina quando o teste manda. O relógio falso vale só para o limite do app.
  const go = join(root, '.git/segue');
  hook('touch .git/comecou; while [ ! -f .git/segue ]; do sleep 0.1; done');
  const realTimeout = globalThis.setTimeout;
  const limits: (() => void)[] = [];
  const timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number, ...args: unknown[]) => {
    if (ms !== 30_000) return realTimeout(run, ms, ...args);
    limits.push(run);
    return realTimeout(() => undefined, 0);
  }) as typeof setTimeout);
  const saving = expect(correctLine(deps, line())).rejects.toThrow(/^A mudança foi salva.*O git não respondeu em 30 s/);
  await vi.waitFor(() => expect(existsSync(join(root, '.git/comecou'))).toBe(true), 10_000);
  for (const expire of limits) expire();
  await saving;
  // O primeiro commit ainda anda e segura o `index.lock`.
  await expect(correctLine(deps, line())).rejects.toThrow(SAVED);
  writeFileSync(go, '');
  await vi.waitFor(async () => expect(await subjects()).toHaveLength(2), 10_000);
  await vi.waitFor(() => expect(existsSync(join(root, '.git/index.lock'))).toBe(false), 10_000);
  timers.mockRestore();

  expect((await correctLine(deps, line())).lines[0]!.text).toBe('O SAP caiu.');
  expect(await subjects()).toHaveLength(2);
  expect(await status()).toBe('');
}, 30_000);
