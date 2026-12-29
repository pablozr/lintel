import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { parse } from 'yaml';
import { FakeAgent } from '../src/main/modules/workflow/adapters/fake-agent';
import { prune, runCoverageEval, scoreCoverage } from './cobertura';

const M = '2026-01-05-1000';
const clocks = ['00:05', '00:15', '00:25', '00:35', '00:45', '00:55'];
const item = (id: string, t: string) => `  - { id: ${id}, texto: Pedido ${id}., criterios: [Vale.], origem: { reuniao: ${M}, t: "${t}", falante: outros } }\n`;
const SOURCE = `projeto: Eval
regras:
${item('RN-01', '00:05')}${item('RN-02', '00:25')}${item('RN-03', '00:25')}${item('RN-04', '00:55')}perguntas:
  - { id: PA-01, pergunta: Qual?, sobre: [RN-04] }
  - { id: PA-02, pergunta: Quando?, sobre: [RN-02] }
`;
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-cob-'));
  mkdirSync(join(dir, 'dataset', 'um'), { recursive: true });
  mkdirSync(join(dir, 'requisitos'));
  writeFileSync(join(dir, 'requisitos', 'um.yaml'), SOURCE);
  const segmentos = clocks.map((_, i) => ({ inicioMs: 5000 + i * 10_000, fimMs: 9000 + i * 10_000, falante: 'outros', trilha: 'sistema', texto: `Fala ${i}.`, palavras: [] }));
  writeFileSync(join(dir, 'dataset', 'um', 'transcricao-ref.json'), JSON.stringify({ versao: 2, modelo: 'ref', falantes: {}, segmentos }));
});
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const gap = (time: string) => ({ meeting: M, time, speaker: 'outros', quote: '', request: `Pedido ${time}` });

it('tira só item que é o único da fala, com as perguntas sobre ele', () => {
  const { source, removed } = prune(SOURCE);
  expect(removed.map((r) => r.id)).toEqual(['RN-01', 'RN-04']);
  const left = parse(source) as { regras: { id: string }[]; perguntas: { id: string }[] };
  expect(left.regras.map((r) => r.id)).toEqual(['RN-02', 'RN-03']);
  expect(left.perguntas.map((q) => q.id)).toEqual(['PA-02']);
  expect(prune(SOURCE, 1).removed.map((r) => r.id)).toEqual(['RN-04']);
});

it('vale a fala exata ou a vizinha, e conta o acerto por acaso', () => {
  const removed = ['00:05', '00:35', '00:55'].map((time) => ({ id: time, text: '', meeting: M, time }));
  const score = scoreCoverage(removed, [gap('00:05'), gap('00:25')], new Map([[M, clocks]]));
  expect(score.results.map((r) => r.match)).toEqual(['exata', 'vizinha', null]);
  expect(score.chance).toBeCloseTo(4 / 6);
  const invalid = scoreCoverage(removed, [gap('99:59')], new Map([[M, clocks]]));
  expect(invalid.results[0]?.match).toBeNull();
  expect(invalid.chance).toBe(0);
});

it('roda a skill cobertura sobre os requisitos podados e grava o relatório', async () => {
  const run = async (times: string[]) => {
    const falas = times.map((t) => `  - { pedido: Algo., origem: { reuniao: ${M}, t: "${t}", falante: outros } }\n`).join('');
    const fake = (id: 'claude' | 'codex' | 'opencode') =>
      new FakeAgent(id, () => [{ type: 'escrever', path: 'requisitos/cobertura.yaml', content: `falas:\n${falas}` }, { type: 'fim' }]);
    return runCoverageEval(
      {
        root: resolve(__dirname, '..'), dataset: join(dir, 'dataset'), reports: join(dir, 'reports'), agents: ['claude'], vezes: 1, cases: ['um'],
        requirements: join(dir, 'requisitos'), model: null, date: '2026-12-25', signal: new AbortController().signal,
      },
      { claude: fake('claude'), codex: fake('codex'), opencode: fake('opencode') },
      () => undefined,
    );
  };
  const good = await run(['00:05', '00:45']);
  expect(good.runs[0]!.error).toBeNull();
  expect(good.passed).toBe(true);
  expect(good.report).toContain('achou 2 de 2 (100%), 1 na fala exata (50%)');
  const bad = await run(['00:05']);
  expect(bad.passed).toBe(false);
  expect(bad.report).toContain('**não achado**: RN-04');
});

