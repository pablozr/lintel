import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CorrectEverywhereInput } from '../../../../shared/contracts';
import { linesToReplace } from '../../../../shared/replace-words';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { readCorrections, reapplyCorrections } from '../domain/corrections';
import { readTranscriptJson, transcriptJson, type Transcript, type TranscriptSegment } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { correctEverywhere } from './correct-everywhere';
import { correctLine } from './correct-line';

const ID = '2026-12-17-1430';
const TEXTS = ['O çape caiu.', 'Nada aqui.', 'Sem o çape, o Çape não anda.', 'çapeira não.'];

let root: string;
let dir: string;
let deps: MeetingsDeps;
let commits: { paths: readonly string[]; message: string }[];

function segment(text: string, i: number): TranscriptSegment {
  const words = text.split(' ');
  const at = (n: number) => i * 10_000 + Math.round((n * 5_000) / words.length);
  return {
    startMs: at(0),
    endMs: at(words.length),
    speaker: 'voce',
    track: 'mic',
    text,
    words: words.map((word, n) => ({ startMs: at(n), endMs: at(n + 1), text: ` ${word}` })),
  };
}

const transcriptOf = (texts: readonly string[]): Transcript => ({ model: 'teste', segments: texts.map(segment) });
const file = (name: string) => readFileSync(join(dir, name), 'utf8');
const texts = () => readTranscriptJson(file('transcricao.json'))!.segments.map((s) => s.text);
const saved = () => readCorrections(file('correcoes.json'))!;

function seed(list: readonly string[] = TEXTS): void {
  writeFileSync(join(dir, 'transcricao.json'), transcriptJson(transcriptOf(list)));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-trocar-'));
  dir = join(root, 'reunioes', ID);
  mkdirSync(dir, { recursive: true });
  commits = [];
  deps = {
    files: new FsMeetingFiles(),
    git: { commit: async (_dir: string, paths: readonly string[], message: string) => void commits.push({ paths, message }), retry: async () => false },
    projectDir: () => root,
    voices: new MemoryVoiceStore(),
  } as unknown as MeetingsDeps;
  seed();
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const input = (over: Partial<CorrectEverywhereInput> = {}, lines: number[] = [0, 2]): CorrectEverywhereInput => ({
  projectId: 'p',
  meetingId: ID,
  term: 'çape',
  replacement: 'SAP',
  caseSensitive: false,
  lines: lines.map((line) => ({ line, current: texts()[line]! })),
  ...over,
});

describe('trocar em todas as falas', () => {
  it('troca as falas escolhidas, guarda o original de cada uma e faz um só commit', async () => {
    const { lines } = await correctEverywhere(deps, input());
    expect(texts()).toEqual(['O SAP caiu.', 'Nada aqui.', 'Sem o SAP, o SAP não anda.', 'çapeira não.']);
    expect(lines[2]).toMatchObject({ text: 'Sem o SAP, o SAP não anda.', original: { text: TEXTS[2], speaker: 'voce' } });
    expect(lines[1]?.original).toBeUndefined();
    expect(saved().map((c) => [c.startMs, c.original.text, c.text])).toEqual([
      [0, TEXTS[0], 'O SAP caiu.'],
      [20_000, TEXTS[2], 'Sem o SAP, o SAP não anda.'],
    ]);
    expect(file('transcricao.md')).toContain('O SAP caiu.');
    expect(commits).toEqual([{ paths: [`reunioes/${ID}`], message: `reunioes: corrige a transcrição de ${ID}` }]);
  });

  it('serve à transcrição importada, sem tempo por palavra', async () => {
    const imported = transcriptOf(TEXTS);
    for (const s of imported.segments) s.words = [];
    writeFileSync(join(dir, 'transcricao.json'), transcriptJson(imported));
    await correctEverywhere(deps, input());
    expect(texts()[2]).toBe('Sem o SAP, o SAP não anda.');
  });

  it('troca só as da lista escolhida', async () => {
    await correctEverywhere(deps, input({}, [2]));
    expect(texts()[0]).toBe(TEXTS[0]);
    expect(saved()).toHaveLength(1);
  });

  it('a fala já corrigida guarda o original do modelo, e voltar a ele apaga a correção', async () => {
    await correctLine(deps, { projectId: 'p', meetingId: ID, line: 0, current: TEXTS[0]!, text: 'O çape parou.', speaker: 'voce' });
    await correctEverywhere(deps, input({}, [0]));
    expect(saved()).toEqual([expect.objectContaining({ original: { text: TEXTS[0], speaker: 'voce' }, text: 'O SAP parou.' })]);
    await correctEverywhere(deps, input({ term: 'SAP parou', replacement: 'çape caiu' }, [0]));
    expect(texts()[0]).toBe(TEXTS[0]);
    expect(saved()).toEqual([]);
  });

  it('volta no lugar quando a reunião é transcrita de novo', async () => {
    await correctEverywhere(deps, input());
    const fresh = transcriptOf(['O çape caiu', 'Nada aqui.', 'Sem o çape, o çape não anda.', 'çapeira não.']);
    const { transcript } = reapplyCorrections(fresh, saved(), readTranscriptJson(file('transcricao.json')));
    expect(transcript.segments.map((s) => s.text)).toEqual(texts());
  });

  it('não grava nada se uma das falas mudou desde a prévia', async () => {
    const stale = input();
    stale.lines[1]!.current = 'Sem o çape.';
    await expect(correctEverywhere(deps, stale)).rejects.toThrow('A transcrição mudou');
    await expect(correctEverywhere(deps, input({ lines: [{ line: 9, current: 'x' }] }))).rejects.toThrow('A transcrição mudou');
    // A fala escolhida já não tem o termo: a prévia era de outra conta.
    await expect(correctEverywhere(deps, input({}, [1]))).rejects.toThrow('A transcrição mudou');
    expect(texts()).toEqual(TEXTS);
    expect(commits).toEqual([]);
  });

  it('recusa a lista toda quando uma fala ficaria vazia ou grande demais, e diz qual', async () => {
    seed(['çape.', 'O çape caiu.', 'çape']);
    await expect(correctEverywhere(deps, input({ replacement: '' }, [1, 2]))).rejects.toThrow('00:20 ficaria vazia');
    await expect(correctEverywhere(deps, input({ replacement: 'a'.repeat(5_000) }, [1]))).rejects.toThrow('00:10 passaria de 5000');
    expect(texts()).toEqual(['çape.', 'O çape caiu.', 'çape']);
    expect(commits).toEqual([]);
  });

  it('recusa termo vazio, lista vazia, fala repetida e troca que não muda nada', async () => {
    await expect(correctEverywhere(deps, input({ term: '  ' }))).rejects.toThrow('Escreva');
    await expect(correctEverywhere(deps, input({ lines: [] }))).rejects.toThrow('Escolha');
    await expect(correctEverywhere(deps, input({}, [0, 0]))).rejects.toThrow('inválida');
    await expect(correctEverywhere(deps, input({ replacement: 'çape', caseSensitive: true }, [0]))).rejects.toThrow('A transcrição mudou');
    expect(commits).toEqual([]);
  });

  it('não grava por cima de um arquivo de correções estragado', async () => {
    writeFileSync(join(dir, 'correcoes.json'), '{ quebrado');
    await expect(correctEverywhere(deps, input())).rejects.toThrow('estragado');
    expect(file('correcoes.json')).toBe('{ quebrado');
    expect(texts()).toEqual(TEXTS);
  });

  it('o clique duplo grava uma vez, e a correção de uma fala ao mesmo tempo não se perde', async () => {
    const batch = input();
    const results = await Promise.allSettled([correctEverywhere(deps, batch), correctEverywhere(deps, batch)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(commits).toHaveLength(1);

    seed();
    writeFileSync(join(dir, 'correcoes.json'), '{"correcoes":[]}');
    await Promise.all([
      correctEverywhere(deps, input()),
      correctLine(deps, { projectId: 'p', meetingId: ID, line: 1, current: TEXTS[1]!, text: 'Tudo aqui.', speaker: 'voce' }),
    ]);
    expect(texts()).toEqual(['O SAP caiu.', 'Tudo aqui.', 'Sem o SAP, o SAP não anda.', 'çapeira não.']);
    expect(saved()).toHaveLength(3);
  });

  it('se a gravação falha no meio, o original não se perde, não há commit e repetir conserta', async () => {
    const real = new FsMeetingFiles();
    let fail = true;
    deps.files = Object.assign(Object.create(real) as FsMeetingFiles, {
      writeText: (path: string, data: string) =>
        fail && path.endsWith('transcricao.json') ? Promise.reject(new Error('disco cheio')) : real.writeText(path, data),
    });
    await expect(correctEverywhere(deps, input())).rejects.toThrow('disco cheio');
    expect(texts()).toEqual(TEXTS);
    expect(saved().map((c) => c.original.text)).toEqual([TEXTS[0], TEXTS[2]]);
    expect(commits).toEqual([]);

    fail = false;
    await correctEverywhere(deps, input());
    expect(saved().map((c) => c.original.text)).toEqual([TEXTS[0], TEXTS[2]]);
    expect(commits).toHaveLength(1);
  });

  it('grava o texto da prévia, com espaço sobrando no substituto, e repetir o lote é recusado', async () => {
    const preview = linesToReplace(texts(), 'çape', ' $& SAP ', false);
    const batch = input({ replacement: ' $& SAP ' }, preview.map((c) => c.line));
    await correctEverywhere(deps, batch);
    expect(preview.map((c) => texts()[c.line])).toEqual(preview.map((c) => c.after));
    expect(texts()[0]).toBe('O $& SAP caiu.');
    await expect(correctEverywhere(deps, { ...batch, lines: preview.map((c) => ({ line: c.line, current: c.after })) })).rejects.toThrow('A transcrição mudou');
    expect(commits).toHaveLength(1);
  });

  it('depois de duas trocas seguidas, o original ainda é o do modelo e dá para voltar a ele', async () => {
    await correctEverywhere(deps, input());
    await correctEverywhere(deps, input({ term: 'sap', replacement: 'ERP' }));
    expect(saved().map((c) => c.original.text)).toEqual([TEXTS[0], TEXTS[2]]);
    for (const line of [0, 2]) await correctLine(deps, { projectId: 'p', meetingId: ID, line, current: texts()[line]!, text: TEXTS[line]!, speaker: 'voce' });
    expect(texts()).toEqual(TEXTS);
    expect(saved()).toEqual([]);
  });
});
