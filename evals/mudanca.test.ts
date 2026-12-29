import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readRequirements } from '../src/main/modules/artifacts/domain/requirements';
import { FakeAgent } from '../src/main/modules/workflow/adapters/fake-agent';
import { runChangeEval, scoreChange, secondMeeting } from './mudanca';
import { APPROVED_REQUIREMENTS } from './run';

const M1 = '2026-01-05-1000';
const M2 = '2026-01-12-1000';
const SECOND = `reuniao: ${M2}
falantes: { "sistema:0": Ana }
podem: [RN-04]
falas:
  - { de: voce, texto: Bom dia. }
  - { de: "sistema:0", texto: Agora são dois., muda: RN-01, depois: "dois" }
  - { de: voce, texto: Certo. }
  - { de: "sistema:0", texto: O outro pode tirar., tira: RN-02 }
  - { de: voce, texto: Tiro. }
  - { de: voce, texto: Mais alguma coisa? }
  - { de: "sistema:0", texto: Quero um aviso., novo: aviso }
`;
const second = secondMeeting(SECOND);
const at = (line: number) => second.clocks[line]!;
const item = (id: string, text: string, meeting = M1, t = '00:05') =>
  `  - { id: ${id}, texto: ${text}, criterios: [Vale.], origem: { reuniao: ${meeting}, t: "${t}", falante: "Ana" } }\n`;
const APPROVED = `projeto: Eval\nregras:\n${item('RN-01', 'É um.')}${item('RN-02', 'Existe.')}${item('RN-03', 'Fica.')}${item('RN-04', 'Junto.')}`;
const GOOD =
  `projeto: Eval\nregras:\n${item('RN-01', 'São dois.', M2, at(1))}${item('RN-03', 'Fica.')}${item('RN-04', 'Junto dois.')}${item('RN-05', 'Dá um aviso.', M2, at(6))}` +
  `removidos:\n  - { id: RN-02, motivo: Ninguém usa., origem: { reuniao: ${M2}, t: "${at(4)}", falante: Você } }\n`;
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-mud-'));
  for (const folder of ['dataset/um', 'requisitos', 'mudanca']) mkdirSync(join(dir, folder), { recursive: true });
  writeFileSync(join(dir, 'requisitos', 'um.yaml'), APPROVED);
  writeFileSync(join(dir, 'mudanca', 'um.yaml'), SECOND);
  const segmentos = [{ inicioMs: 5000, fimMs: 9000, falante: 'sistema:0', trilha: 'sistema', texto: 'Fala.', palavras: [] }];
  writeFileSync(join(dir, 'dataset', 'um', 'transcricao-ref.json'), JSON.stringify({ versao: 2, modelo: 'ref', falantes: { 'sistema:0': 'Ana' }, segmentos }));
});
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

async function run(content: string) {
  const fake = (id: 'claude' | 'codex' | 'opencode') => new FakeAgent(id, () => [{ type: 'escrever', path: 'requisitos/requisitos.yaml', content }, { type: 'fim' }]);
  return runChangeEval(
    {
      root: resolve(__dirname, '..'), dataset: join(dir, 'dataset'), changes: join(dir, 'mudanca'), requirements: join(dir, 'requisitos'), reports: join(dir, 'reports'),
      agents: ['claude'], vezes: 1, cases: ['um'], model: null, date: '2026-12-25', signal: new AbortController().signal,
    },
    { claude: fake('claude'), codex: fake('codex'), opencode: fake('opencode') },
    () => undefined,
  );
}

it('passa quando só mudou o que foi pedido, com a fala certa', async () => {
  const { passed, runs, report } = await run(GOOD);
  expect(runs[0]!.error).toBeNull();
  expect(runs[0]!.score).toMatchObject({ extra: [], problems: [] });
  expect(passed).toBe(true);
  expect(report).toContain('mudou junto, aceito: RN-04');
  expect(existsSync(join(dir, 'reports', '2026-12-25-mudanca', 'claude-um-1.yaml'))).toBe(true);
});

it('reprova item mexido à toa, mesmo com as mudanças certas', async () => {
  const { passed, runs } = await run(GOOD.replace('Fica.', 'Fica igual.'));
  expect(runs[0]!.error).toBeNull();
  expect(runs[0]!.score!.extra).toEqual(['RN-03']);
  expect(passed).toBe(false);
});

it('reprova quem não mudou nada', async () => {
  const { passed, runs } = await run(APPROVED);
  expect(runs[0]!.score!.results.map((r) => r.faults[0])).toEqual(['não mudou', 'não mudou', 'nenhum item novo cita a fala']);
  expect(passed).toBe(false);
});

it('aponta a fala errada e o texto que não diz o que foi decidido', () => {
  const snapshot = (text: string) => ({ text, criteria: [], speech: null, inferred: false });
  const speech = { meeting: M2, time: at(5), speaker: 'Ana', quote: '' };
  const change = { items: [{ id: 'RN-01', before: snapshot('É um.'), after: snapshot('São três.'), reason: '', speech }], others: [] };
  expect(scoreChange(second, change as never).results[0]!.faults).toEqual(['não diz o que foi decidido', 'não cita a fala que pediu']);
});

// O gabarito cita IDs de um arquivo versionado: se um dos dois mudar sozinho, a nota deixa de valer.
it('os casos do repositório citam itens que existem e que a versão aprovada ainda não atende', () => {
  const root = resolve(__dirname, '..');
  const cases = readdirSync(join(root, 'evals', 'mudanca')).map((f) => f.replace('.yaml', ''));
  expect(cases).toHaveLength(4);
  for (const caso of cases) {
    const { requirements } = readRequirements(readFileSync(join(root, APPROVED_REQUIREMENTS, `${caso}.yaml`), 'utf8'));
    const items = new Map([...requirements!.functional, ...requirements!.nonFunctional, ...requirements!.rules].map((i) => [i.id, i]));
    const { expected, allowed } = secondMeeting(readFileSync(join(root, 'evals', 'mudanca', `${caso}.yaml`), 'utf8'));
    expect(expected.filter((e) => e.id)).toHaveLength(2);
    const additions = expected.filter((e) => e.kind === 'novo');
    expect(additions).toHaveLength(caso === 'presencial-3p' ? 1 : 0);
    for (const addition of additions) {
      expect(addition.pattern).not.toBeNull();
      for (const item of items.values()) expect([item.text, ...item.criteria].join('\n')).not.toMatch(addition.pattern!);
    }
    for (const { id, pattern } of expected) {
      if (!id) continue;
      expect(items.has(id), `${caso} ${id}`).toBe(true);
      if (pattern) expect([items.get(id)!.text, ...items.get(id)!.criteria].join('\n')).not.toMatch(pattern);
    }
    for (const id of allowed) expect(items.has(id)).toBe(true);
  }
});

it('escolhe o conteúdo certo entre dois itens da mesma fala em qualquer ordem', async () => {
  const extra = item('RN-06', 'Regra complementar.', M2, at(6));
  for (const text of [GOOD.replace('regras:\n', 'regras:\n' + extra), GOOD.replace('removidos:', extra + 'removidos:')]) {
    const result = await run(text);
    expect(result.runs[0]?.score?.results.at(-1)).toMatchObject({ id: 'RN-05', faults: [] });
    expect(result.passed).toBe(true);
  }
});

it('não permite retirar um item que podia mudar junto', async () => {
  const result = await run(GOOD.replace(item('RN-04', 'Junto dois.'), ''));
  expect(result.runs[0]?.score?.extra).toEqual(['RN-04']);
  expect(result.passed).toBe(false);
});

it('não aprova se a cópia do resultado falhar depois da pontuação', async () => {
  mkdirSync(join(dir, 'reports'));
  writeFileSync(join(dir, 'reports', '2026-12-25-mudanca'), 'bloqueio');
  const result = await run(GOOD);
  expect(result.runs[0]?.score?.problems).toEqual([]);
  expect(result.runs[0]?.error).toBeTruthy();
  expect(result.passed).toBe(false);
  expect(result.report).toContain('0 de 1');
});

it('o presencial exige duzentos reais, cinco últimos e total mensal de vendas', () => {
  const { expected } = secondMeeting(readFileSync(join(__dirname, 'mudanca', 'presencial-3p.yaml'), 'utf8'));
  const [minimum, history, monthly] = expected.map((e) => e.pattern!);
  expect('R$ 200,00').toMatch(minimum!);
  for (const wrong of ['R$ 2000', 'R$ 200,01', 'R$ 200.000']) expect(wrong).not.toMatch(minimum!);
  for (const right of ['últimos 5', '5 últimos', 'últimos cinco']) expect(right).toMatch(history!);
  expect('O vendedor consulta seu cadastro.').not.toMatch(monthly!);
  expect('O vendedor consulta o total de vendas.').not.toMatch(monthly!);
  expect('O vendedor vê o total de vendas no mês.').toMatch(monthly!);
});
