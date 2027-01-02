import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readable } from '../../../platform/errors';
import { GitRepo } from '../../../platform/git';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { GitMeetingCommits } from '../adapters/git-meeting-commits';
import { readTranscriptJson, transcriptJson } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { correctEverywhere } from './correct-everywhere';
import { correctLine } from './correct-line';
import { nameSpeakers } from './name-speakers';
import { recoverRecordings } from './recover-recordings';

const quiet = { check: async () => undefined };

// O git é de verdade, vários processos por teste: com a CPU ocupada, o padrão de 20 s estourou.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** O disco que enche no meio da gravação de `full`, e o outro programa que segura `held` contra a troca. */
const disk = vi.hoisted(() => ({ full: '', held: '' }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  const is = (path: unknown, name: string) => name !== '' && String(path).split(/[\\/]/).pop()!.startsWith(name);
  return {
    ...real,
    writeFile: async (path: string, text: string, options?: Parameters<typeof real.writeFile>[2]) => {
      if (!is(path, disk.full)) return real.writeFile(path, text, options);
      await real.writeFile(path, text.slice(0, 20), options);
      throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    },
    rename: async (from: string, to: string) => {
      if (is(to, disk.held)) throw Object.assign(new Error(`EPERM: operation not permitted, rename '${from}'`), { code: 'EPERM' });
      return real.rename(from, to);
    },
  };
});

/** Com o git de verdade: a mudança foi para o disco, e só o commit falhou. */

const A = '2026-12-17-1430';
const B = '2026-12-18-0900';
const SAVED = /^A mudança foi salva, mas falta registrá-la no histórico do projeto \(git\)\. Para registrar, repita o pedido ou salve algo de novo nesta reunião\. Motivo: /;
let root: string;
let git: SimpleGit;
let deps: MeetingsDeps;
let notices: string[];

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
  notices = [];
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
  deps = { files: new FsMeetingFiles(), git: new GitMeetingCommits(quiet), projectDir: () => root, voices: new MemoryVoiceStore(), clock: { now: () => new Date(2026, 11, 19) }, notify: (title: string, body: string) => void notices.push(`${title}: ${body}`) } as unknown as MeetingsDeps;
});
afterEach(() => {
  Object.assign(disk, { full: '', held: '' });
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
  await vi.waitFor(() => expect(existsSync(join(root, '.git/comecou'))).toBe(true), 30_000);
  for (const expire of limits) expire();
  await saving;
  // O primeiro commit ainda anda e segura o `index.lock`.
  await expect(correctLine(deps, line())).rejects.toThrow(SAVED);
  writeFileSync(go, '');
  await vi.waitFor(async () => expect(await subjects()).toHaveLength(2), 30_000);
  await vi.waitFor(() => expect(existsSync(join(root, '.git/index.lock'))).toBe(false), 30_000);
  timers.mockRestore();

  expect((await correctLine(deps, line())).lines[0]!.text).toBe('O SAP caiu.');
  expect(await subjects()).toHaveLength(2);
  expect(await status()).toBe('');
});

type Save = () => Promise<unknown>;
const FILES = ['correcoes.json', 'transcricao.json', 'transcricao.md'] as const;
const meeting = () => Object.fromEntries(FILES.map((file) => [file, existsSync(path(A, file)) ? read(A, file) : null]));
/** A próxima gravação do arquivo falha, como com o antivírus segurando ele. Devolve se ela aconteceu. */
const failOnce = (file: string) => {
  const write = deps.files.writeText.bind(deps.files);
  let failed = false;
  const spy = vi.spyOn(deps.files, 'writeText').mockImplementation(async (target, text) => {
    if (failed || !target.endsWith(file)) return write(target, text);
    failed = true;
    throw new Error(`EBUSY: resource busy or locked, open '${target}'`);
  });
  return () => (spy.mockRestore(), failed);
};
/** Reabrir: o app esqueceu o commit pendente, e a tela mostra o que está no disco. */
const reopen = () => void (deps.git = new GitMeetingCommits(quiet));
const shown = (index: number) => readTranscriptJson(read(A, 'transcricao.json'))!.segments[index]!;
/** Salvar a fala como a tela reaberta a mostra, com o texto que a pessoa queria. */
const fromScreen = (text: string, speaker = 'sistema:0') => correctLine(deps, line({ current: shown(0).text, text, speaker }));
const everywhereBack = () => ({ ...everywhere(), term: 'SAP', replacement: 'çape', lines: [{ line: 0, current: 'O SAP caiu.' }, { line: 1, current: 'O SAP voltou.' }] });

// Antes, o que já estava salvo; o pedido; e o mesmo pedido pela tela reaberta.
const SAVES: [string, Save | null, Save, Save][] = [
  ['corrigir fala', null, () => correctLine(deps, line()), () => fromScreen('O SAP caiu.')],
  ['corrigir de novo', () => correctLine(deps, line()), () => correctLine(deps, line({ current: 'O SAP caiu.', text: 'Caiu.' })), () => fromScreen('Caiu.')],
  ['trocar falante', null, () => correctLine(deps, line({ text: 'O çape caiu.', speaker: 'sistema:1' })), () => fromScreen('O çape caiu.', 'sistema:1')],
  ['desfazer correção', () => correctLine(deps, line()), () => correctLine(deps, line({ current: 'O SAP caiu.', text: 'O çape caiu.' })), () => fromScreen('O çape caiu.')],
  // Com as falas já trocadas, a tela reaberta não oferece a troca: a pessoa salva uma delas.
  ['trocar palavra', null, () => correctEverywhere(deps, everywhere()), () => (shown(0).text === 'O SAP caiu.' ? fromScreen('O SAP caiu.') : correctEverywhere(deps, everywhere()))],
  ['desfazer a troca', () => correctEverywhere(deps, everywhere()), () => correctEverywhere(deps, everywhereBack()), () => (shown(0).text === 'O çape caiu.' ? fromScreen('O çape caiu.') : correctEverywhere(deps, everywhereBack()))],
  ['dar nome a falante', null, () => nameSpeakers(deps, names(A)), () => nameSpeakers(deps, names(A))],
];

it.each(SAVES.flatMap(([name, before, save, again]) => FILES.flatMap((file) => [[name, file, 'na mesma tela', before, save, save] as const, [name, file, 'reabrindo', before, save, again] as const])))(
  '%s, com falha em %s, e repetir %s: os três arquivos combinam, num commit só',
  async (_name, file, how, before, save, again) => {
    await before?.();
    const start = meeting();
    const commits = (await subjects()).length;
    // Sem falha nenhuma, é assim que fica.
    deps.git = { commit: async () => undefined, retry: async () => false };
    await save();
    const expected = meeting();
    for (const [name, text] of Object.entries(start)) {
      if (text === null) rmSync(path(A, name), { force: true });
      else writeFileSync(path(A, name), text);
    }
    reopen();

    const failed = failOnce(file);
    const first = await save().catch((error: Error) => error);
    // Um arquivo que este pedido não grava não tem como falhar.
    if (!failed()) return expect(expected[file]).toBe(start[file]);
    expect(first).toMatchObject({ message: expect.stringMatching(/^EBUSY/) });
    expect(await subjects()).toHaveLength(commits);
    if (how === 'reabrindo') reopen();
    await again();
    expect(meeting()).toEqual(expected);
    expect(await status()).toBe('');
    expect(await subjects()).toHaveLength(commits + 1);
  },
);

it.each(FILES)('com falha em %s, a fala que mudou por outro caminho não é sobrescrita', async (file) => {
  const failed = failOnce(file);
  await expect(correctLine(deps, line())).rejects.toThrow('EBUSY');
  failed();
  writeFileSync(path(A, 'transcricao.json'), read(A, 'transcricao.json').replace(/O (çape|SAP) caiu\./, 'Outro texto.'));
  const before = meeting();
  await expect(correctLine(deps, line())).rejects.toThrow('A transcrição mudou');
  await expect(correctEverywhere(deps, everywhere())).rejects.toThrow('A transcrição mudou');
  expect(meeting()).toEqual(before);
  expect(await subjects()).toHaveLength(1);
});

it.each(FILES.flatMap((file) => [['full', file, /^O disco está cheio/] as const, ['held', file, /^Outro programa/] as const]))(
  '%s em %s no meio da gravação: o arquivo continua inteiro, nada sobra, e repetir termina',
  async (kind, file, phrase) => {
    await correctLine(deps, line());
    const before = meeting();
    const again = () => correctLine(deps, line({ current: 'O SAP caiu.', text: 'Caiu de novo, e ninguém avisou.' }));
    disk[kind] = file;
    expect(((await again().catch(readable)) as Error).message).toMatch(phrase);
    expect(read(A, file)).toBe(before[file]);
    // Com o .json novo e o .md velho, fica só a marca de que falta o .md.
    expect(readdirSync(join(root, 'reunioes', A)).sort()).toEqual(file === 'transcricao.md' ? [FILES[0], FILES[1], 'transcricao.lintel-tmp', FILES[2]].sort() : [...FILES]);
    disk[kind] = '';
    await again();
    for (const name of ['transcricao.json', 'transcricao.md']) expect(read(A, name)).toContain('Caiu de novo, e ninguém avisou.');
    expect(shown(0).text).toBe('Caiu de novo, e ninguém avisou.');
    expect(readdirSync(join(root, 'reunioes', A)).sort()).toEqual([...FILES]);
    expect((await inHead()).every((name) => !name.endsWith('.lintel-tmp'))).toBe(true);
    expect(await status()).toBe('');
    expect(await subjects()).toHaveLength(3);
  },
);

it('salvar sem mudar nada, com o git preso e nada pendente, só fecha o editor', async () => {
  await correctLine(deps, line());
  lock();
  expect((await fromScreen('O SAP caiu.')).lines[0]!.text).toBe('O SAP caiu.');
  // Com algo a registrar, continua avisando, mesmo depois de reabrir o app.
  await expect(fromScreen('Caiu.')).rejects.toThrow(SAVED);
  reopen();
  await expect(fromScreen('Caiu.')).rejects.toThrow(SAVED);
});

it('commit pendente e depois o .md preso: repetir grava o .md antes do commit', async () => {
  lock();
  await expect(correctLine(deps, line())).rejects.toThrow(SAVED);
  unlock();
  const failed = failOnce('transcricao.md');
  const second = () => correctLine(deps, line({ line: 1, current: 'O çape voltou.', text: 'Voltou.', speaker: 'sistema:1' }));
  await expect(second()).rejects.toThrow('EBUSY');
  failed();
  await second();
  expect(read(A, 'transcricao.md')).toContain('Voltou.');
  expect(await status()).toBe('');
  expect(await subjects()).toHaveLength(2);
});

it('reabrir o app com o commit pendente e salvar sem mudar registra o que faltou', async () => {
  lock();
  await expect(correctLine(deps, line())).rejects.toThrow(SAVED);
  unlock();
  reopen();
  await fromScreen('O SAP caiu.');
  expect(await status()).toBe('');
  expect(await subjects()).toHaveLength(2);
  // E sem nada a registrar, nada é criado, nem o arquivo de correções.
  await correctLine(deps, { ...line({ current: 'O çape caiu.', text: 'O çape caiu.' }), meetingId: B });
  expect(existsSync(path(B, 'correcoes.json'))).toBe(false);
});

// Direto no arquivo: o simple-git não deixa configurar o programa do gpg.
const brokenGpg = () => appendFileSync(join(root, '.git/config'), '[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = nao-existe\n');

it.each<[string, () => unknown]>([
  ['sem a pasta .git', () => rmSync(join(root, '.git'), { recursive: true, force: true, maxRetries: 5 })],
  ['índice estragado', () => writeFileSync(join(root, '.git/index'), 'lixo')],
  ['gpg quebrado', () => brokenGpg()],
  ['gpg quebrado depois de um hook que fala', () => (hook('echo "error: aviso do hook" >&2'), brokenGpg())],
  ['hook que o git não consegue abrir', () => (mkdirSync(join(root, '.git/hooks'), { recursive: true }), writeFileSync(join(root, '.git/hooks/pre-commit'), '#!/nao/existe\n', { mode: 0o755 }))],
])('%s: o texto do git vai para o log, e a tela recebe uma frase', async (_, spoil) => {
  await spoil();
  const error = (await correctLine(deps, line()).catch(readable)) as Error;
  expect(error.message).toMatch(SAVED);
  expect(error.message).toMatch(/Motivo: O git recusou o registro\. Confira se o repositório e a configuração do git deste projeto estão em ordem\.$/);
  expect(console.error).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/fatal: |error: /) }));
});

it.each([
  ['error: lint ruim', 'fatal: conserte'],
  ["error: pathspec 'x' did not match any file(s) known to git"],
  ['error: lint.sh: Permission denied'],
])('o hook que escreve como o git continua explicando por que recusou: %s', async (...said) => {
  hook(`${said.map((text) => `echo "${text}" >&2`).join('; ')}; exit 1`);
  const error = (await correctLine(deps, line()).catch(readable)) as Error;
  expect(error.message).toMatch(SAVED);
  expect(error.message).toContain(`Motivo: ${said.join('\n')}.`);
});

it('sem o git no computador, a tela não recebe o texto do sistema', async () => {
  vi.stubEnv('PATH', root);
  const error = (await correctLine(deps, line()).catch(readable).finally(() => vi.unstubAllEnvs())) as Error;
  expect(error.message).toMatch(/^A mudança foi salva.* Motivo: O git recusou o registro\./);
});

it('falhas seguidas ao desfazer não perdem o original, e outra correção depois parte dele', async () => {
  await correctEverywhere(deps, everywhere());
  for (const file of ['transcricao.json', 'correcoes.json', 'transcricao.md']) {
    const failed = failOnce(file);
    await expect(correctLine(deps, line({ current: 'O SAP caiu.', text: 'O çape caiu.' }))).rejects.toThrow('EBUSY');
    expect(failed()).toBe(true);
  }
  const { lines } = await fromScreen('Caiu.');
  expect(lines[0]!.original?.text).toBe('O çape caiu.');
  expect(lines[1]!.original?.text).toBe('O çape voltou.');
  expect(read(A, 'transcricao.md')).toContain('Caiu.');
  expect(await status()).toBe('');
});

it('uma troca que corrige uma fala e desfaz outra guarda os dois originais se o .json falhar', async () => {
  await correctLine(deps, line());
  await correctLine(deps, line({ line: 1, current: 'O çape voltou.', text: 'O SAP voltou ontem.', speaker: 'sistema:1' }));
  const mixed = () => correctEverywhere(deps, { ...everywhereBack(), lines: [{ line: 0, current: 'O SAP caiu.' }, { line: 1, current: 'O SAP voltou ontem.' }] });
  const failed = failOnce('transcricao.json');
  await expect(mixed()).rejects.toThrow('EBUSY');
  failed();
  const { lines } = await mixed();
  expect(lines[0]!.original).toBeUndefined();
  expect(lines[1]).toMatchObject({ text: 'O çape voltou ontem.', original: { text: 'O çape voltou.' } });
  expect(await status()).toBe('');
});

/** O que a próxima abertura do app encontra, sem ninguém repetir o pedido. */
const openApp = () => recoverRecordings({ ...deps, projectDirs: () => [root], recordings: new Map() } as MeetingsDeps);

it.each<[string, Save, string]>([
  ['corrigir fala', () => correctLine(deps, line()), 'O SAP caiu.'],
  ['trocar palavra', () => correctEverywhere(deps, everywhere()), 'O SAP voltou.'],
  ['dar nome a falante', () => nameSpeakers(deps, names(A)), '**Ana**'],
])('%s e cair entre o .json e o .md: a próxima abertura acerta o .md, sem commit sozinha', async (_, save, text) => {
  await save();
  const expected = meeting();
  for (const file of FILES) rmSync(path(A, file), { force: true });
  await git.raw(['reset', '--hard', 'HEAD~1']);
  writeFileSync(path(A, 'transcricao.md'), 'de antes');
  writeFileSync(path(B, 'transcricao.md'), 'mexido pela pessoa');

  const failed = failOnce('transcricao.md');
  await expect(save()).rejects.toThrow('EBUSY');
  expect(failed()).toBe(true);
  expect(read(A, 'transcricao.md')).toBe('de antes');

  await openApp();
  expect(meeting()).toEqual(expected);
  expect(read(A, 'transcricao.md')).toContain(text);
  // Só a reunião interrompida: o .md das outras é de quem mexeu nele.
  expect(read(B, 'transcricao.md')).toBe('mexido pela pessoa');
  expect(await subjects()).toHaveLength(1);
  expect(readdirSync(join(root, 'reunioes', A)).sort()).toEqual(FILES.filter((file) => expected[file] !== null));
  writeFileSync(path(A, 'transcricao.md'), 'mexido depois');
  await openApp();
  expect(read(A, 'transcricao.md')).toBe('mexido depois');
});

it('dar nome e corrigir uma fala ao mesmo tempo: os dois ficam', async () => {
  await Promise.all([nameSpeakers(deps, names(A)), correctLine(deps, line())]);
  const saved = readTranscriptJson(read(A, 'transcricao.json'))!;
  expect(saved.names).toEqual({ 'sistema:0': 'Ana' });
  expect(saved.segments[0]!.text).toBe('O SAP caiu.');
});

describe('a marca de que falta o .md', () => {
  const MARK = 'transcricao.lintel-tmp';
  const stale = async () => {
    const failed = failOnce('transcricao.md');
    await expect(nameSpeakers(deps, names(A))).rejects.toThrow('EBUSY');
    expect(failed()).toBe(true);
  };

  it('com o .md ainda preso na abertura, ela espera a seguinte, e a outra reunião não espera por ela', async () => {
    await stale();
    writeFileSync(path(B, MARK), '');
    disk.held = 'transcricao.md';
    const write = deps.files.writeText.bind(deps.files);
    vi.spyOn(deps.files, 'writeText').mockImplementation(async (file, text) => {
      if (file.includes(B)) disk.held = '';
      return write(file, text);
    });
    await openApp();
    expect(existsSync(path(A, MARK))).toBe(true);
    expect(read(B, 'transcricao.md')).toContain('O çape caiu.');
    await openApp();
    expect(read(A, 'transcricao.md')).toContain('**Ana**');
    expect(existsSync(path(A, MARK))).toBe(false);
  });

  it('o .json que falha depois não apaga a marca da falha anterior', async () => {
    await stale();
    const failed = failOnce('transcricao.json');
    await expect(correctLine(deps, line())).rejects.toThrow('EBUSY');
    failed();
    await openApp();
    expect(read(A, 'transcricao.md')).toContain('**Ana**');
  });

  it('com o .json estragado à mão, o .md fica como está', async () => {
    writeFileSync(path(A, MARK), '');
    writeFileSync(path(A, 'transcricao.json'), '{ quebrado');
    writeFileSync(path(A, 'transcricao.md'), 'o que restou');
    await openApp();
    expect(read(A, 'transcricao.md')).toBe('o que restou');
  });

  it('abrir o app no meio de uma correção não devolve o .md ao texto velho', async () => {
    await stale();
    deps.git = { commit: async () => undefined, retry: async () => false };
    const write = deps.files.writeText.bind(deps.files);
    let correcting: Promise<unknown> | undefined;
    vi.spyOn(deps.files, 'writeText').mockImplementation(async (file, text) => {
      // A recuperação já leu o .json e vai gravar o .md: a correção chega agora e tem tempo de sobra para terminar antes.
      if (!correcting && file.endsWith('transcricao.md')) {
        correcting = correctLine(deps, line());
        await Promise.race([correcting, new Promise((done) => setTimeout(done, 1000))]);
      }
      return write(file, text);
    });
    await openApp();
    await correcting;
    expect(read(A, 'transcricao.json')).toContain('O SAP caiu.');
    expect(read(A, 'transcricao.md')).toContain('O SAP caiu.');
  });

  describe('o que a pessoa escreveu no .md não se perde', () => {
    const MINE = 'editado pela pessoa';
    const edit = () => writeFileSync(path(A, 'transcricao.md'), MINE);
    /** A marca que outro programa segura, ou a queda antes de ela sair. */
    const stuckMark = () => {
      const remove = deps.files.removeFile.bind(deps.files);
      return vi.spyOn(deps.files, 'removeFile').mockImplementation(async (file) => {
        if (file.endsWith(MARK)) throw new Error('EBUSY: resource busy or locked');
        return remove(file);
      });
    };
    const keptWithNotice = async () => {
      await openApp();
      expect(read(A, 'transcricao.md')).toBe(MINE);
      expect(notices).toEqual([expect.stringContaining(A)]);
      expect(existsSync(path(A, MARK))).toBe(false);
      // Avisa uma vez só.
      await openApp();
      expect(notices).toHaveLength(1);
    };

    it('editado depois de um pedido em que só a marca não saiu', async () => {
      const stuck = stuckMark();
      await nameSpeakers(deps, names(A));
      stuck.mockRestore();
      expect(existsSync(path(A, MARK))).toBe(true);
      edit();
      await keptWithNotice();
    });

    it('a marca que não saiu, sem edição nenhuma, sai sem aviso', async () => {
      const stuck = stuckMark();
      await nameSpeakers(deps, names(A));
      stuck.mockRestore();
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('**Ana**');
      expect([notices, existsSync(path(A, MARK))]).toEqual([[], false]);
    });

    it('preso num editor durante o pedido e salvo depois', async () => {
      writeFileSync(path(A, 'transcricao.md'), 'de antes');
      await stale();
      edit();
      await keptWithNotice();
    });

    it('editado antes de um pedido que caiu entre a marca e o .json', async () => {
      edit();
      const stuck = stuckMark();
      const failed = failOnce('transcricao.json');
      await expect(nameSpeakers(deps, names(A))).rejects.toThrow('EBUSY');
      expect(failed()).toBe(true);
      stuck.mockRestore();
      expect(existsSync(path(A, MARK))).toBe(true);
      await openApp();
      // A transcrição não mudou: não há o que refazer nem o que avisar.
      expect([read(A, 'transcricao.md'), notices, existsSync(path(A, MARK))]).toEqual([MINE, [], false]);
    });

    it('editado antes de repetir um pedido que não muda o .json', async () => {
      await nameSpeakers(deps, names(A));
      edit();
      await expect(stale()).resolves.toBeUndefined();
      await openApp();
      expect([read(A, 'transcricao.md'), notices]).toEqual([MINE, []]);
    });

    /** O app cai depois da marca nova e antes do .json: nada mais é gravado, e a marca de antes não volta. */
    const crashBeforeJson = async () => {
      let down = false;
      const write = deps.files.writeText.bind(deps.files);
      const spy = vi.spyOn(deps.files, 'writeText').mockImplementation(async (file, text) => {
        down ||= file.endsWith('transcricao.json');
        if (down) throw new Error('EBUSY: resource busy or locked');
        return write(file, text);
      });
      await expect(correctLine(deps, line())).rejects.toThrow('EBUSY');
      expect(down).toBe(true);
      spy.mockRestore();
    };

    it('cair no pedido seguinte não esquece o .md que já faltava', async () => {
      // Com um .md velho na pasta, só a entrada anterior da marca diz que ele pode ser refeito.
      writeFileSync(path(A, 'transcricao.md'), 'de antes');
      await stale();
      await crashBeforeJson();
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('**Ana**');
      expect(notices).toEqual([]);
    });

    it.each(['', 'lixo', '[1, null]', '{}'])('com a marca sem hash (%j), só refaz o .md que não existe', async (mark) => {
      writeFileSync(path(A, MARK), mark);
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('O çape caiu.');
      writeFileSync(path(A, MARK), mark);
      await openApp();
      expect([notices, existsSync(path(A, MARK))]).toEqual([[], false]);
      writeFileSync(path(A, MARK), mark);
      edit();
      await keptWithNotice();
    });

    it('a marca que não se deixa ler espera a próxima abertura', async () => {
      await stale();
      const readText = deps.files.readText.bind(deps.files);
      const held = vi.spyOn(deps.files, 'readText').mockImplementation(async (file) => {
        if (file.endsWith(MARK)) throw new Error('EBUSY: resource busy or locked');
        return readText(file);
      });
      await openApp();
      expect([existsSync(path(A, 'transcricao.md')), existsSync(path(A, MARK))]).toEqual([false, true]);
      held.mockRestore();
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('**Ana**');
    });

    it('editado depois de uma falha, com outra queda no pedido seguinte', async () => {
      await stale();
      edit();
      await crashBeforeJson();
      await keptWithNotice();
    });

    it('a voz que falha devolve a marca do .md que já faltava', async () => {
      await stale();
      const before = read(A, MARK);
      vi.spyOn(deps.voices, 'clusters').mockImplementationOnce(() => {
        throw new Error('database is locked');
      });
      await expect(nameSpeakers(deps, { ...names(A), names: { 'sistema:0': 'Bia' } })).rejects.toThrow('database is locked');
      expect(read(A, MARK)).toBe(before);
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('**Ana**');
      expect(notices).toEqual([]);
    });

    it('esvaziado pela pessoa continua vazio', async () => {
      await stale();
      writeFileSync(path(A, 'transcricao.md'), '');
      await openApp();
      expect([read(A, 'transcricao.md'), notices.length]).toEqual(['', 1]);
    });

    it('que não se deixou ler durante o pedido, na dúvida, fica', async () => {
      edit();
      const readText = deps.files.readText.bind(deps.files);
      const held = vi.spyOn(deps.files, 'readText').mockImplementation(async (file) => {
        if (file.endsWith('transcricao.md')) throw new Error('EBUSY: resource busy or locked');
        return readText(file);
      });
      await expect(nameSpeakers(deps, names(A))).rejects.toThrow('EBUSY');
      held.mockRestore();
      expect(read(A, 'transcricao.json')).toContain('Ana');
      await keptWithNotice();
    });

    it('o .md apagado depois da falha volta', async () => {
      writeFileSync(path(A, 'transcricao.md'), 'de antes');
      await stale();
      rmSync(path(A, 'transcricao.md'));
      await openApp();
      expect(read(A, 'transcricao.md')).toContain('**Ana**');
    });
  });
});
