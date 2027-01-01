import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const SAVED = /^A mudança foi salva\. Só falta registrá-la no histórico do projeto \(git\).* Motivo: /;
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

describe('o que ficou pendente entra depois do próximo commit do app', () => {
  const pendingInMerge = async () => {
    await git.checkoutLocalBranch('outra');
    writeFileSync(join(root, 'texto.md'), 'outra');
    await git.add('.').commit('outra');
    await git.checkout('main');
    await git.raw(['merge', '--no-ff', '--no-commit', 'outra']);
    await expect(nameSpeakers(deps, names(A))).rejects.toThrow(/Motivo: Há um merge em andamento.*cancele-o\.$/);
  };

  it('terminado o merge, sem levar o que a pessoa fez por fora', async () => {
    await pendingInMerge();
    await git.commit('merge da pessoa');
    writeFileSync(path(A, 'transcricao.md'), 'mudado por fora');
    writeFileSync(path(A, 'rascunho.md'), 'da pessoa');
    await nameSpeakers(deps, names(B));
    await vi.waitFor(async () => expect((await subjects())[0]).toBe(`reunioes: dá nome aos falantes de ${A}`), 10_000);
    expect((await git.raw(['show', '--format=', '--name-only', 'HEAD'])).trim()).toBe(`reunioes/${A}/transcricao.json`);
    expect((await status()).trim().split('\n').sort()).toEqual([`?? reunioes/${A}/rascunho.md`, `?? reunioes/${A}/transcricao.md`]);
  });

  it('se a pessoa já fez o commit dela, não sobra nada a fazer', async () => {
    await pendingInMerge();
    await git.add('.').commit('a pessoa levou tudo');
    await nameSpeakers(deps, names(B));
    // Uma volta inteira da fila: o pendente já teve a vez dele.
    await deps.git.commit(root, [`reunioes/${B}`], 'nada');
    expect((await subjects())[0]).toBe(`reunioes: dá nome aos falantes de ${B}`);
    expect(await deps.git.retry(root, [`reunioes/${A}`])).toBe(false);
  });

  it('com nome que parece padrão, arquivo apagado, hook calado e o stage da pessoa', async () => {
    writeFileSync(path(A, 'some.md'), 'x');
    await git.add('.').commit('mais um');
    rmSync(path(A, 'some.md'));
    for (const file of ['[ab].md', 'à mão.md']) writeFileSync(path(A, file), file);
    mkdirSync(join(root, '.git/hooks'), { recursive: true });
    writeFileSync(join(root, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    await deps.git.commit(root, [`reunioes/${A}`], 'reunião A');
    expect((await subjects())[0]).toBe('mais um');
    rmSync(join(root, '.git/hooks/pre-commit'));

    writeFileSync(path(A, 'a.md'), 'da pessoa: casa com [ab].md');
    writeFileSync(join(root, 'meu.md'), 'preparado');
    await git.add('meu.md');
    await nameSpeakers(deps, names(B));
    await vi.waitFor(async () => expect((await subjects())[0]).toBe('reunião A'), 10_000);
    expect(fileNames(await git.raw(['show', '--format=', '--name-only', '-z', 'HEAD']))).toEqual(['[ab].md', 'some.md', 'à mão.md'].map((file) => `reunioes/${A}/${file}`));
    expect((await status()).trim().split('\n').sort()).toEqual(['?? reunioes/' + A + '/a.md', 'A  meu.md']);
  });

  it('a pessoa começa outro merge antes da vez dele: nada entra, e continua pendente', async () => {
    await pendingInMerge();
    await git.commit('merge da pessoa');
    const real = GitRepo.prototype.underway;
    const underway = vi.spyOn(GitRepo.prototype, 'underway').mockImplementationOnce(real).mockResolvedValueOnce('merge');
    await nameSpeakers(deps, names(B));
    await vi.waitFor(() => expect(underway).toHaveBeenCalledTimes(2));
    await deps.git.commit(root, [`reunioes/${B}`], 'nada');
    expect((await subjects())[0]).toBe(`reunioes: dá nome aos falantes de ${B}`);
    expect(await deps.git.retry(root, [`reunioes/${A}`])).toBe(true);
    expect(await status()).toBe('');
  });

  it('um pedido novo na mesma reunião, antes da vez do pendente, não vira dois commits', async () => {
    await pendingInMerge();
    await git.commit('merge da pessoa');
    await Promise.all([nameSpeakers(deps, names(B)), nameSpeakers(deps, names(A))]);
    await deps.git.commit(root, [`reunioes/${B}`], 'nada');
    expect((await subjects()).filter((subject) => subject.includes(A))).toHaveLength(1);
    expect(await status()).toBe('');
  });
});
