import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FakeAgent } from '../src/main/modules/workflow/adapters/fake-agent';
import { readStressVerdicts, runStressEval, stressCases } from './estresse';

const root = resolve(__dirname, '..');
const REQUIREMENTS = `projeto: Oficina
funcionais:
  - { id: RF-01, texto: O sistema deve guardar o CPF de quem deixa a peça., criterios: [A ficha mostra o CPF.] }
`;
const card = (alvo = 'RF-01') =>
  `  - { cenario: O dono morre e a família quer buscar a peça sem a ficha., alvo: ${alvo}, muda: [{ se: a família puder buscar, entao: o sistema aceita outro documento }, { se: não puder, entao: a entrega é recusada }], sugestao: Aceitar. }\n`;
const GAP = { id: 'L1', veredito: 'achada', cartao: 'C1', trecho: 'a família quer buscar a peça' };
const GOOD = { id: 'C1', veredito: 'util', motivo: null, trecho: null };
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-est-'));
  const segmentos = [{ inicioMs: 0, fimMs: 900, falante: 'outros', trilha: 'sistema', texto: 'Bom dia.', palavras: [] }];
  const transcript = JSON.stringify({ versao: 2, modelo: 'ref', falantes: {}, segmentos });
  for (const path of ['dataset/um', 'gabarito/vazio', 'requisitos']) mkdirSync(join(dir, path), { recursive: true });
  writeFileSync(join(dir, 'dataset/um/transcricao-ref.json'), transcript);
  writeFileSync(join(dir, 'requisitos/um.yaml'), REQUIREMENTS);
  writeFileSync(join(dir, 'gabarito/um.yaml'), 'lacunas:\n  - { id: L1, alvos: [RF-01], texto: Outra pessoa busca a peça., porque: Acontece. }\n');
  writeFileSync(join(dir, 'gabarito/vazio.yaml'), 'lacunas: []\n');
  writeFileSync(join(dir, 'gabarito/vazio/transcricao-ref.json'), transcript);
  writeFileSync(join(dir, 'gabarito/vazio/requisitos.yaml'), REQUIREMENTS);
});
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

async function run(cards: string, verdicts: object[], cases = ['um'], lenses = 'privacidade, pre-mortem') {
  const prompts: string[] = [];
  const author = new FakeAgent('claude', (input) => {
    prompts.push(input.prompt);
    return [{ type: 'escrever', path: 'projeto/estresse.yaml', content: `lentes: [${lenses}]\ncartoes:${cards ? `\n${cards}` : ' []\n'}` }, { type: 'fim' }];
  });
  const judge = new FakeAgent('codex', () => [{ type: 'escrever', path: 'veredito.json', content: JSON.stringify(verdicts) }, { type: 'fim' }]);
  const result = await runStressEval(
    {
      root, dataset: join(dir, 'dataset'), reports: join(dir, 'reports'), answers: join(dir, 'gabarito'), requirements: join(dir, 'requisitos'),
      agents: ['claude'], vezes: 1, cases, judgeFor: () => 'codex', judgeModel: null, model: null, date: '2026-12-31', signal: new AbortController().signal,
    },
    { claude: author, codex: judge, opencode: new FakeAgent('opencode', () => []) },
    () => undefined,
  );
  return { ...result, prompts };
}

it('os casos são os do gabarito', () => {
  expect(stressCases(join(dir, 'gabarito'))).toEqual(['um', 'vazio']);
  expect(stressCases(join(root, 'evals', 'estresse'))).toEqual(['jargao', 'online-2p', 'presencial-3p', 'sem-lacuna']);
});

it('passa com a lacuna achada e o cartão útil, numa chamada só, com as lentes no pedido', async () => {
  const { runs, passed, report, prompts } = await run(card(), [GAP, GOOD]);
  expect(runs[0]!.error).toBeNull();
  expect(report).toContain('| um | 1 | 1 (100%) | 1 | 0 | 0 |');
  expect(passed).toBe(true);
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain('- privacidade:');
  expect(readFileSync(join(dir, 'reports/2026-12-31-estresse/claude-um-1.yaml'), 'utf8')).toContain('alvo: RF-01');
});

const five = [1, 2, 3, 4, 5].map((n) => ({ ...GOOD, id: `C${n}` }));

// Um caso por teste: cada um cria projeto e repositório git, e juntos passavam do tempo com a máquina ocupada.
it.each([
  ['lacuna perdida', card(), [{ id: 'L1', veredito: 'nao' }, GOOD], false],
  ['cartão inútil', card(), [GAP, { id: 'C1', veredito: 'inutil', motivo: 'generico' }], false],
  ['cinco cartões', card().repeat(5), [GAP, ...five], true],
  ['seis cartões', card().repeat(6), [GAP, ...five], false],
])('com %s, a rodada passa ou reprova pela meta', async (_, cards, verdicts, passes) => {
  expect((await run(cards, verdicts)).passed).toBe(passes);
});

it('reprova com ID inexistente e diz qual', async () => {
  const { passed, report } = await run(card() + card('RF-99'), [GAP, GOOD]);
  expect(passed).toBe(false);
  expect(report).toContain('RF-99');
});

it('reprova se o arquivo não diz as lentes do pedido', async () => {
  expect((await run(card(), [GAP, GOOD], ['um'], 'falha')).report).toContain('e o pedido levou "privacidade, pre-mortem"');
});

it('no caso sem lacuna, vale até um cartão, e sem cartão o juiz nem roda', async () => {
  const none = await run('', [], ['vazio']);
  expect(none.runs[0]).toMatchObject({ error: null, verdicts: { gaps: [], cards: [] } });
  expect((await run(card().repeat(2), [GOOD, { ...GOOD, id: 'C2' }], ['vazio'])).report).toContain('mais de 1 cartão no caso sem lacuna');
});

it('nota que falta, se repete ou cita o que não existe conta contra a skill', () => {
  const cards = [{ scenario: 'A família quer buscar a peça sem a ficha.', target: 'RF-01', paths: [{ condition: 'a família puder buscar', outcome: 'o sistema aceita outro documento com foto' }, { condition: 'não puder', outcome: 'a entrega é recusada' }], suggestion: 'Aceitar.' }];
  const read = (...entries: object[]) => readStressVerdicts(JSON.stringify(entries), [{ id: 'L1', texto: 'Outra pessoa busca.' }], cards, REQUIREMENTS);
  expect(read(GAP, GOOD)).toMatchObject({ gaps: [{ found: true, card: 'C1' }], cards: [{ useful: true }] });
  expect(read()).toMatchObject({ gaps: [{ found: false }], cards: [{ useful: false }] });
  expect(read(GAP, GAP, GOOD, GOOD)).toMatchObject({ gaps: [{ found: false }], cards: [{ useful: false }] });
  expect(read({ ...GAP, trecho: 'a prefeitura fecha a rua da oficina' }).gaps[0]!.found).toBe(false);
  expect(read({ ...GAP, trecho: 'o sistema aceita outro documento' }).gaps[0]!.found).toBe(true);
  expect(read({ ...GAP, cartao: 'C7' }).gaps[0]!.found).toBe(false);
  const answered = { id: 'C1', veredito: 'inutil', motivo: 'respondido' };
  expect(read({ ...answered, trecho: 'O sistema deve guardar o CPF' }).cards[0]).toMatchObject({ useful: false, note: null });
  expect(read(answered).cards[0]).toMatchObject({ useful: false, note: expect.stringContaining('trecho') });
});
