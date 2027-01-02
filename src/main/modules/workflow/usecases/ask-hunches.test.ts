import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CONSENT_VERSION, hunchChannels, type Architecture, type ProviderId, type RunEvent } from '../../../../shared/contracts';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo } from '../../../platform/git';
import { FakeAgent, type FakeStep } from '../adapters/fake-agent';
import { GitCodeSource } from '../adapters/git-code-source';
import { GitRedactedCopy } from '../adapters/git-redacted-copy';
import { GitWorkspace } from '../adapters/git-workspace';
import { SkillFiles } from '../adapters/skill-files';
import { SqliteChatStore } from '../adapters/sqlite-chat-store';
import { SqliteHunchStore } from '../adapters/sqlite-hunch-store';
import { SqliteRedactionStore } from '../adapters/sqlite-redaction-store';
import { TempCodeWorkspace } from '../adapters/temp-code-workspace';
import { registerHunchIpc } from '../hunch.ipc';
import { LINK_INSTRUCTIONS } from '../domain/hunch-links';
import type { ConsentRecord, WorkflowDeps } from '../ports';
import { answerHunch } from './answer-hunch';
import { askHunches } from './ask-hunches';
import { cancelRun } from './cancel-run';
import { linkHunches, linkingHunches } from './link-hunches';
import { runAgent } from './run-agent';
import { sendMessage } from './send-message';
import { showHunches } from './show-hunches';
import { skipHunches } from './skip-hunches';

let base: string;
let dir: string;
let db: Database;
let claude: FakeAgent;
let deps: WorkflowDeps;
let events: RunEvent[];
let enabled: boolean;
let approved: boolean;
let names: string[] | null;
let consents: Partial<Record<ProviderId, ConsentRecord>>;

const reply = (...items: [string, string[]][]): FakeStep[] => [
  { type: 'texto', text: JSON.stringify(items.map(([pergunta, opcoes]) => ({ pergunta, opcoes }))) },
  { type: 'fim' },
];
const WHERE: [string, string[]] = ['Onde o sistema vai rodar?', ['Na nuvem', 'Num servidor da empresa']];
const DOWN: [string, string[]] = ['O que acontece se a internet cair?', ['Espera ela voltar', 'Continua sem internet']];

beforeEach(async () => {
  base = mkdtempSync(join(tmpdir(), 'lintel-palpite-'));
  dir = join(base, 'projeto');
  mkdirSync(join(dir, 'requisitos'), { recursive: true });
  writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Portal\n');
  writeFileSync(join(dir, 'requisitos', 'requisitos.yaml'), 'funcionais:\n  - texto: A Maria Souza aprova o pedido.\n');
  const repo = new GitRepo(dir);
  await repo.init();
  await repo.commitAll('projeto: cria');
  db = openDatabase(':memory:');
  db.prepare("INSERT INTO projects (id, name, dir, created_at) VALUES ('p1', 'Portal', ?, 'x')").run(dir);
  enabled = true;
  approved = true;
  names = null;
  events = [];
  consents = { claude: { acceptedAt: 'x', version: CONSENT_VERSION } };
  claude = new FakeAgent('claude', () => [{ type: 'escrever', path: 'arquitetura/nota.md', content: 'nota\n' }, { type: 'texto', text: 'Pronto.' }, { type: 'fim' }]);
  claude.answer = () => reply(WHERE, DOWN);
  let runs = 0;
  deps = {
    agents: { claude, codex: claude, opencode: claude },
    chat: new SqliteChatStore(db),
    workspace: new GitWorkspace({ check: async () => undefined }),
    projectDir: () => dir,
    approved: async () => approved,
    skills: new SkillFiles(join(__dirname, '..', 'skills')),
    prefs: { get: () => ({ defaultProvider: 'claude', stageProviders: {} }), set: (s) => s, consents: () => consents, acceptConsent: () => undefined },
    queue: { enqueue: () => `job-${++runs}`, cancel: async () => undefined },
    checks: { afterRun: async () => ({ written: [], problems: [], reviewFindings: null, next: null }) },
    redaction: new SqliteRedactionStore(db, async () => names),
    redactedCopy: new GitRedactedCopy(join(base, 'ocultos')),
    hunches: { enabled: () => enabled, store: new SqliteHunchStore(db), readDecisions: (yaml) => JSON.parse(yaml) as Architecture['decisions'] },
    code: {
      links: { get: () => null, set: () => undefined },
      source: new GitCodeSource(),
      workspace: new TempCodeWorkspace(join(base, 'pastas')),
      approvals: { get: async () => null, approve: async () => undefined },
      chooseFolder: async () => null,
      privateDirs: () => [],
    },
    emit: (event) => events.push(event),
    clock: { now: () => '2027-01-01T10:00:00.000Z' },
  };
});

afterEach(async () => {
  vi.restoreAllMocks();
  db.close();
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** Começa a gerar a arquitetura: a execução fica na fila, como enquanto o arquiteto trabalha. */
function generate(skill = 'arquiteto'): string {
  sendMessage(deps, { projectId: 'p1', stage: 'arquitetura', text: 'Gere a arquitetura.', provider: 'claude', skill });
  return deps.chat.activeRun('p1', 'arquitetura')!.id;
}
const end = (runId: string, state = 'pronto') => db.prepare('UPDATE runs SET state = ? WHERE id = ?').run(state, runId);
const ask = (limit?: number) => askHunches(deps, 'p1', limit);

it('pergunta sobre os requisitos aprovados, com o provedor e o modelo da geração, e guarda o palpite', async () => {
  const runId = generate();
  const round = await ask();
  expect(round).toEqual({ runId, open: [{ question: WHERE[0], options: WHERE[1] }, { question: DOWN[0], options: ['Continua sem internet', 'Espera ela voltar'] }] });
  expect(claude.asks[0]!.prompt).toContain('aprova o pedido');
  expect(claude.asks[0]).toMatchObject({ model: deps.chat.getRun(runId)!.model, effort: null });
  expect(answerHunch(deps, runId, WHERE[0], 'Na nuvem')?.open).toHaveLength(1);
  expect(answerHunch(deps, runId, DOWN[0], null)).toBeNull();
  expect(deps.hunches.store.answered('p1')).toEqual([{ question: WHERE[0], options: WHERE[1], answer: 'Na nuvem' }]);
});

it.each<[string, () => void]>([
  ['a opção está desligada', () => (enabled = false)],
  ['o projeto foi silenciado', () => deps.hunches.store.mute('p1')],
  ['o provedor está sem consentimento', () => (consents = {})],
  ['o aviso de dados aceito é antigo', () => (consents = { claude: { acceptedAt: 'x', version: CONSENT_VERSION - 1 } })],
  ['os requisitos não estão aprovados', () => (approved = false)],
  ['a arquitetura já existe', () => (mkdirSync(join(dir, 'arquitetura')), writeFileSync(join(dir, 'arquitetura', 'decisoes.yaml'), 'decisoes: []\n'))],
  ['os requisitos são grandes demais', () => writeFileSync(join(dir, 'requisitos', 'requisitos.yaml'), 'x'.repeat(60_001))],
])('não chama o provedor quando %s', async (_name, change) => {
  generate();
  change();
  expect(await ask()).toBeNull();
  expect(claude.asks).toEqual([]);
});

it('não pergunta sem geração em curso nem em outra skill', async () => {
  expect(await ask()).toBeNull();
  generate('eco');
  expect(await ask()).toBeNull();
  expect(claude.asks).toEqual([]);
});

it('pedidos ao mesmo tempo e a volta à etapa usam uma chamada só', async () => {
  generate();
  const [a, b] = await Promise.all([ask(), ask()]);
  expect(a).toEqual(b);
  expect(await ask()).toEqual(a);
  expect(claude.asks).toHaveLength(1);
});

it('pulou: não reaparece na mesma geração, e o que já respondeu fica', async () => {
  const runId = generate();
  await ask();
  answerHunch(deps, runId, WHERE[0], 'Na nuvem');
  skipHunches(deps, runId);
  expect(await ask()).toBeNull();
  expect(deps.hunches.store.answered('p1')).toHaveLength(1);
  // Com um palpite guardado, gerar de novo não pergunta outra vez.
  end(runId);
  generate();
  expect(await ask()).toBeNull();
  expect(claude.asks).toHaveLength(1);
});

it.each<[string, () => FakeStep[]]>([
  ['falha', () => [{ type: 'erro', message: 'limite do plano: A Maria Souza aprova' }]],
  ['é inválida', () => [{ type: 'texto', text: 'Claro! Onde vai rodar?' }, { type: 'fim' }]],
  ['para no meio', () => [{ type: 'texto', text: '[{"pergunta"' }]],
  ['demora', () => [{ type: 'esperar-cancelar' }]],
])('a resposta que %s não vira cartão, não repete a chamada e não aparece no console', async (_name, answer) => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined));
  const runId = generate();
  claude.answer = answer;
  expect(await ask(3000)).toBeNull();
  expect(await ask()).toBeNull();
  expect(claude.asks).toHaveLength(1);
  expect(JSON.stringify(spies.flatMap((spy) => spy.mock.calls))).not.toMatch(/Maria|pergunta|rodar/);
  // A geração nem fica sabendo.
  expect(deps.chat.getRun(runId)).toMatchObject({ state: 'na-fila', error: null });
});

it('o app caiu durante a chamada: ao reabrir, não gasta outra', async () => {
  const runId = generate();
  deps.hunches.store.claim(runId, 'p1');
  expect(await ask()).toBeNull();
  expect(claude.asks).toEqual([]);
});

it.each<[string, (runId: string) => void]>([
  ['a geração terminou', (runId) => end(runId)],
  ['a geração foi cancelada', (runId) => end(runId, 'cancelado')],
  ['desligaram a opção', () => (enabled = false)],
  ['silenciaram o projeto', () => deps.hunches.store.mute('p1')],
])('%s durante a chamada: a resposta atrasada é descartada', async (_name, change) => {
  const runId = generate();
  claude.answer = () => (change(runId), reply(WHERE));
  expect(await ask()).toBeNull();
  expect(deps.hunches.store.questions(runId)).toEqual([]);
});

it('apagaram os palpites com o cartão aberto: o clique atrasado não guarda nada', async () => {
  const runId = generate();
  await ask();
  deps.hunches.store.clear();
  expect(answerHunch(deps, runId, WHERE[0], 'Na nuvem')).toBeNull();
  expect(deps.hunches.store.answered('p1')).toEqual([]);
});

it('o projeto saiu do app durante a chamada: não sobra pergunta dele', async () => {
  generate();
  claude.answer = () => (db.exec("DELETE FROM projects WHERE id = 'p1'"), reply(WHERE));
  expect(await ask()).toBeNull();
  expect(db.prepare('SELECT count(*) AS n FROM hunch_rounds').get()!['n']).toBe(0);
});

it('só aceita uma opção da lista, uma vez, e só enquanto a geração está em curso', async () => {
  const runId = generate();
  await ask();
  expect(() => answerHunch(deps, runId, WHERE[0], 'Outra coisa')).toThrow('opção inválida');
  answerHunch(deps, runId, WHERE[0], 'Na nuvem');
  // O clique repetido não troca a resposta nem responde a pergunta seguinte.
  expect(answerHunch(deps, runId, WHERE[0], 'Num servidor da empresa')?.open).toHaveLength(1);
  end(runId);
  expect(answerHunch(deps, runId, DOWN[0], 'Espera ela voltar')).toBeNull();
  expect(answerHunch(deps, 'nao-existe', DOWN[0], null)).toBeNull();
  expect(deps.hunches.store.answered('p1').map((h) => h.answer)).toEqual(['Na nuvem']);
});

it('com a ocultação ligada, o nome não sai, e a pergunta volta com ele', async () => {
  names = ['Maria Souza'];
  generate();
  claude.answer = ({ prompt }) => {
    const marker = /A (\S+) aprova/.exec(prompt)![1]!;
    return reply([`Por onde ${marker} aprova?`, ['Pelo celular', 'Pelo computador']]);
  };
  const round = await ask();
  expect(claude.asks[0]!.prompt).not.toMatch(/Maria|Souza/);
  expect(round!.open[0]!.question).toBe('Por onde Maria Souza aprova?');
});

it('o palpite não chega ao arquiteto, a outro agente, à pasta, ao git, aos eventos nem a outra tabela', async () => {
  const SECRET = 'Guardar no cofre azul';
  const QUESTION = 'Onde ficam os comprovantes?';
  claude.answer = () => reply([QUESTION, [SECRET, 'Guardar na nuvem']]);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, QUESTION, SECRET);

  const ctx = { checkpoint: null, save: () => undefined, signal: new AbortController().signal };
  await runAgent(deps, runId, ctx);
  expect(deps.chat.getRun(runId)!.state).toBe('pronto');
  sendMessage(deps, { projectId: 'p1', stage: 'roadmap', text: 'Gere o roadmap.', provider: 'claude', skill: 'eco' });
  await runAgent(deps, deps.chat.activeRun('p1', 'roadmap')!.id, ctx);
  expect(claude.runs).toHaveLength(2);

  const sent = JSON.stringify([claude.runs, claude.asks, events]);
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'));
  const history = (await new GitRepo(dir).log()).map((c) => c.message);
  expect(files.length).toBeGreaterThan(3);
  expect(history.length).toBeGreaterThan(1);
  // As tabelas que a busca, o servidor MCP e a conversa leem.
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'hunch_rounds'").all().map((t) => String(t['name']));
  const rows = JSON.stringify(tables.map((name) => db.prepare(`SELECT * FROM "${name}"`).all()));
  for (const text of [SECRET, QUESTION]) for (const place of [sent, files.join('\n'), history.join('\n'), rows]) expect(place).not.toContain(text);
  expect(deps.hunches.store.answered('p1')[0]!.answer).toBe(SECRET);
});

function channels(): Map<string, (...args: unknown[]) => unknown> {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  registerHunchIpc({ handle: (channel: string, handler: (...args: unknown[]) => unknown) => void handlers.set(channel, handler) } as never, deps);
  return handlers;
}

it('o canal recusa o que não é texto', () => {
  const handlers = channels();
  expect([...handlers.keys()].sort()).toEqual(Object.values(hunchChannels).sort());
  expect(() => handlers.get(hunchChannels.answer)!(null, 'r1', 'x?', 3)).toThrow();
  for (const channel of [hunchChannels.ask, hunchChannels.beside]) expect(() => handlers.get(channel)!(null, { id: 'p1' })).toThrow();
});

/** Um nome que só existe numa opção: achá-lo fora do banco é vazamento. */
const RARE = 'Zanzibar Quimérico';
const CHARGE: [string, string[]] = ['Quem cobra o cliente?', [RARE, 'O banco']];
const decision = (id: string, title: string, question: string | null) =>
  ({ id, title, framing: question && { question, options: [], chosen: 'Escolha', changesIf: 'x' } }) as unknown as Architecture['decisions'][number];
const HOSTING = decision('D-01', 'Hospedagem gerenciada', 'Em que lugar o sistema fica hospedado?');
const OFFLINE = decision('D-02', 'Fila local', 'Como o sistema se comporta sem internet?');
const decide = (...decisions: Architecture['decisions']) => {
  mkdirSync(join(dir, 'arquitetura'), { recursive: true });
  writeFileSync(join(dir, 'arquitetura', 'decisoes.yaml'), JSON.stringify(decisions));
};
const links = (...items: [string, string][]): FakeStep[] => [{ type: 'texto', text: JSON.stringify(items.map(([pergunta, decisao]) => ({ pergunta, decisao }))) }, { type: 'fim' }];
const beside = async () => (await showHunches(deps, 'p1'))?.hunches.map((h) => [h.decision, h.answer]);

/** A geração inteira: três perguntas, as respostas da pessoa, a arquitetura pronta e a ligação. */
async function architecture(choices: (string | null)[], answer: () => FakeStep[] = () => links(['P1', 'D-01'], ['P2', 'D-02'], ['P3', 'nenhuma'])): Promise<string> {
  claude.answer = () => reply(WHERE, DOWN, CHARGE);
  const runId = generate();
  await ask();
  [WHERE, DOWN, CHARGE].forEach(([question], i) => i < choices.length && answerHunch(deps, runId, question, choices[i]!));
  skipHunches(deps, runId);
  claude.answer = answer;
  claude.asks.length = 0;
  decide(HOSTING, OFFLINE);
  end(runId);
  await linkHunches(deps, runId, 'p1');
  return runId;
}

it('o texto exato que vai ao provedor tem todas as perguntas da geração e as decisões, e nada do palpite', async () => {
  await architecture(['Na nuvem']);
  expect(claude.asks).toHaveLength(1);
  const sent = claude.asks[0]!;
  expect(JSON.parse(sent.prompt)).toEqual({
    perguntas: [{ id: 'P1', texto: WHERE[0] }, { id: 'P2', texto: DOWN[0] }, { id: 'P3', texto: CHARGE[0] }],
    decisoes: [
      { id: 'D-01', titulo: 'Hospedagem gerenciada', pergunta: 'Em que lugar o sistema fica hospedado?' },
      { id: 'D-02', titulo: 'Fila local', pergunta: 'Como o sistema se comporta sem internet?' },
    ],
  });
  expect(sent.instructions).toBe(LINK_INSTRUCTIONS);
  expect(sent).toMatchObject({ effort: null });
  expect(await beside()).toEqual([['D-01', 'Na nuvem']]);
});

it('o pedido é igual byte a byte, qualquer que seja a resposta, e nenhuma opção sai', async () => {
  const sent = new Set<string>();
  for (const choices of [['Na nuvem'], ['Num servidor da empresa', 'Espera ela voltar', RARE], [null, 'Continua sem internet', null], [null, null, RARE]]) {
    await architecture(choices);
    expect(claude.asks).toHaveLength(1);
    sent.add(JSON.stringify({ ...claude.asks[0]!, cwd: '', signal: null }));
    db.exec('DELETE FROM hunch_rounds');
    await rm(join(dir, 'arquitetura'), { recursive: true });
  }
  expect(sent.size).toBe(1);
  for (const option of [...WHERE[1], ...DOWN[1], ...CHARGE[1], 'Não sei', 'Pular']) expect([...sent][0]).not.toContain(option);
});

it('o palpite e a ligação não chegam ao log, aos eventos, à pasta nem a outra tabela', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined));
  await architecture(['Na nuvem', null, RARE], () => links(['P3', 'D-01']));
  expect(await beside()).toEqual([['D-01', RARE]]);
  const files = readdirSync(base, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'));
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'hunch_rounds'").all().map((t) => String(t['name']));
  const rows = tables.map((name) => db.prepare(`SELECT * FROM "${name}"`).all());
  expect(JSON.stringify([claude.runs, claude.asks, events, files, rows, spies.flatMap((spy) => spy.mock.calls)])).not.toContain(RARE);
});

it.each<[string, (string | null)[], () => void]>([
  ['ninguém respondeu', [null, null, null], () => undefined],
  ['pularam tudo', [], () => undefined],
  ['a opção foi desligada', ['Na nuvem'], () => (enabled = false)],
  ['silenciaram o projeto depois de responder', ['Na nuvem'], () => deps.hunches.store.mute('p1')],
  ['o provedor está sem consentimento', ['Na nuvem'], () => (consents = {})],
  ['o aviso de dados aceito é antigo', ['Na nuvem'], () => (consents = { claude: { acceptedAt: 'x', version: CONSENT_VERSION - 1 } })],
  ['os palpites foram apagados', ['Na nuvem'], () => deps.hunches.store.clear()],
  ['ainda há uma execução na etapa', ['Na nuvem'], () => generate('eco')],
  ['não há decisões', ['Na nuvem'], () => decide()],
  ['a arquitetura é antiga, sem a pergunta da decisão', ['Na nuvem'], () => decide(decision('D-01', 'Hospedagem', null))],
  ['o arquivo das decisões está quebrado', ['Na nuvem'], () => writeFileSync(join(dir, 'arquitetura', 'decisoes.yaml'), 'isto não abre')],
])('não gasta a chamada da ligação quando %s', async (_name, choices, change) => {
  const runId = await architecture(choices, () => []);
  db.exec('UPDATE hunch_rounds SET decisions = NULL');
  claude.asks.length = 0;
  change();
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toEqual([]);
});

it.each<[string, () => FakeStep[]]>([
  ['falha', () => [{ type: 'erro', message: 'limite do plano' }]],
  ['não é JSON', () => [{ type: 'texto', text: 'A P1 é a D-01.' }, { type: 'fim' }]],
  ['cita decisão que não existe', () => links(['P1', 'D-99'])],
  ['cita pergunta que não existe', () => links(['P9', 'D-01'], ['p1', 'D-01'])],
  ['liga a mesma pergunta duas vezes', () => links(['P1', 'D-01'], ['P1', 'D-02'])],
  ['é grande demais', () => [...links(['P1', 'D-01']).slice(0, 1), { type: 'texto', text: ' '.repeat(4_000) }, { type: 'fim' }]],
  ['traz tipos errados', () => [{ type: 'texto', text: '[null, 3, {"pergunta":"P1","decisao":["D-01"]}, {"pergunta":{},"decisao":"D-01"}]' }, { type: 'fim' }]],
])('a ligação que %s não mostra a linha e não repete a chamada', async (_name, answer) => {
  const runId = await architecture(['Na nuvem'], answer);
  expect(await beside()).toEqual([]);
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(1);
});

it('a ligação que demora desiste no prazo, e a linha não aparece', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(OFFLINE, HOSTING);
  claude.answer = () => [{ type: 'esperar-cancelar' }];
  await linkHunches(deps, runId, 'p1', 50);
  expect(await beside()).toEqual([]);
});

it('ID repetido no arquivo não recebe a linha', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(HOSTING, { ...OFFLINE, id: 'D-01' });
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(2);
  expect(await beside()).toEqual([]);
});

it('duas respostas diferentes para a mesma decisão: nenhuma aparece; "Não sei" não conta como resposta', async () => {
  await architecture(['Na nuvem', 'Espera ela voltar'], () => links(['P1', 'D-01'], ['P2', 'D-01']));
  expect(await beside()).toEqual([]);
  db.exec('DELETE FROM hunch_rounds');
  await rm(join(dir, 'arquitetura'), { recursive: true });
  await architecture(['Na nuvem', null], () => links(['P1', 'D-01'], ['P2', 'D-01']));
  expect(await beside()).toEqual([['D-01', 'Na nuvem']]);
});

it('arquitetura editada perde a linha até a próxima execução, que liga de novo uma vez só', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(decision('D-01', 'Hospedagem gerenciada', 'Quem paga a hospedagem?'), OFFLINE);
  expect(await beside()).toEqual([]);
  claude.answer = () => links(['P1', 'nenhuma']);
  await linkHunches(deps, runId, 'p1');
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(2);
  expect(await beside()).toEqual([]);
});

it.each<[string, () => void]>([
  ['apagaram os palpites', () => deps.hunches.store.clear()],
  ['o projeto saiu do app', () => db.exec("DELETE FROM projects WHERE id = 'p1'")],
  ['a arquitetura mudou', () => decide(OFFLINE)],
  ['desligaram a opção', () => (enabled = false)],
])('%s durante a ligação: a resposta atrasada não mostra nada', async (_name, change) => {
  await architecture(['Na nuvem'], () => (change(), links(['P1', 'D-01'])));
  expect((await beside()) ?? []).toEqual([]);
});

it('apagar os palpites apaga as ligações', async () => {
  await architecture(['Na nuvem']);
  deps.hunches.store.clear();
  expect(db.prepare('SELECT questions, decisions, links FROM hunch_rounds').all()).toEqual([{ questions: '[]', decisions: null, links: '[]' }]);
});

it('com a ocultação ligada, o nome não sai nem na pergunta nem na decisão', async () => {
  names = ['Maria Souza'];
  claude.answer = () => reply(['Por onde Maria Souza aprova?', ['Pelo celular', 'Pelo computador']]);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, 'Por onde Maria Souza aprova?', 'Pelo celular');
  decide(decision('D-01', 'Maria Souza aprova no app', 'Como Maria Souza aprova?'));
  end(runId);
  claude.answer = () => links(['P1', 'D-01']);
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(2);
  expect(JSON.stringify(claude.asks)).not.toMatch(/Maria|Souza/);
  expect(await beside()).toEqual([['D-01', 'Pelo celular']]);
});

it('a geração termina sem esperar a ligação, e a tela espera por ela', async () => {
  claude = new FakeAgent('claude', () => [{ type: 'escrever', path: 'arquitetura/decisoes.yaml', content: JSON.stringify([HOSTING]) }, { type: 'texto', text: 'Pronto.' }, { type: 'fim' }]);
  deps.agents = { claude, codex: claude, opencode: claude };
  claude.answer = () => reply(WHERE);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, WHERE[0], 'Na nuvem');
  claude.answer = () => links(['P1', 'D-01']);
  await runAgent(deps, runId, { checkpoint: null, save: () => undefined, signal: new AbortController().signal });
  expect(deps.chat.getRun(runId)!.state).toBe('pronto');
  expect(linkingHunches('p1')).toBeDefined();
  expect(await channels().get(hunchChannels.beside)!(null, 'p1')).toMatchObject({ hunches: [{ decision: 'D-01', question: WHERE[0], answer: 'Na nuvem' }] });
  enabled = false;
  expect(await channels().get(hunchChannels.beside)!(null, 'p1')).toBeNull();
});

it.each(['Ana "Nina" Lima', 'LOJA\\ana.lima'])('com a ocultação ligada, um nome que o JSON escreve de outro jeito também não sai: %s', async (name) => {
  names = [name];
  const runId = await architecture(['Na nuvem']);
  decide(decision('D-01', `${name} cuida da hospedagem`, `Onde ${name} hospeda o sistema?`));
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(2);
  expect(claude.asks[1]!.prompt).not.toMatch(/Nina|ana\.lima/);
});

it('outra execução que termina durante a ligação não faz a tela desistir dela', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(OFFLINE, HOSTING);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  claude.ask = async function* () {
    await held;
    yield { type: 'texto', text: '[{"pergunta":"P1","decisao":"D-01"}]' };
    yield { type: 'fim' };
  };
  const first = linkHunches(deps, runId, 'p1');
  await vi.waitFor(() => expect(db.prepare('SELECT decisions FROM hunch_rounds').get()!['decisions']).toContain('["D-02","Fila local"'));
  void linkHunches(deps, runId, 'p1');
  await new Promise((resolve) => setTimeout(resolve, 100));
  const shown = beside();
  setTimeout(release, 50);
  expect(await shown).toEqual([['D-01', 'Na nuvem']]);
  await first;
});

it('decisões grandes demais não viram uma chamada longa', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(decision('D-01', 'x'.repeat(60_000), 'Onde roda?'));
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(1);
});

/** O que a v0.2.3 fazia ao pular: as perguntas sem resposta saíam do banco. */
const skipLikeV023 = (runId: string) => {
  const kept = deps.hunches.store.questions(runId)!.filter((hunch) => hunch.answer !== undefined);
  db.prepare('UPDATE hunch_rounds SET questions = ? WHERE run_id = ?').run(JSON.stringify(kept), runId);
};
const answered = (...hunches: [[string, string[]], string | null | undefined][]) => JSON.stringify(hunches.map(([[question, options], answer]) => ({ question, options, answer })));

it.each<[string, string]>([
  ['já filtrada pelo "Pular"', answered([WHERE, 'Na nuvem'])],
  ['com todas respondidas', answered([WHERE, 'Na nuvem'], [DOWN, null], [CHARGE, RARE])],
  ['ainda com pergunta aberta', answered([WHERE, 'Na nuvem'], [DOWN, undefined])],
])('a rodada gravada pela v0.2.3, %s, fica guardada e nunca gera a chamada', async (_name, questions) => {
  const runId = generate();
  db.prepare('INSERT INTO hunch_rounds (run_id, project_id, questions) VALUES (?, ?, ?)').run(runId, 'p1', questions);
  // Mexer nela com a versão nova não a torna completa.
  answerHunch(deps, runId, DOWN[0], 'Espera ela voltar');
  skipHunches(deps, runId);
  decide(HOSTING, OFFLINE);
  end(runId);
  for (const change of [() => undefined, () => decide(OFFLINE)]) {
    change();
    await linkHunches(deps, runId, 'p1');
  }
  expect(claude.asks).toEqual([]);
  expect(deps.hunches.store.answered('p1')[0]).toMatchObject({ question: WHERE[0], answer: 'Na nuvem' });
  expect(await beside()).toEqual([]);
});

it('a rodada nova que a v0.2.3 filtrou, numa volta à versão antiga, também não gera a chamada', async () => {
  claude.answer = () => reply(WHERE, DOWN, CHARGE);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, WHERE[0], 'Na nuvem');
  skipLikeV023(runId);
  decide(HOSTING, OFFLINE);
  end(runId);
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(1);
});

it('o app fechou com o cartão aberto: as perguntas sem resposta vão junto', async () => {
  claude.answer = () => reply(WHERE, DOWN, CHARGE);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, DOWN[0], 'Espera ela voltar');
  decide(HOSTING, OFFLINE);
  end(runId);
  await linkHunches(deps, runId, 'p1');
  expect((JSON.parse(claude.asks[1]!.prompt) as { perguntas: unknown[] }).perguntas).toHaveLength(3);
});

it('silenciar o projeto não esconde a ligação já feita, e a próxima mudança não gera outra', async () => {
  const runId = await architecture(['Na nuvem']);
  deps.hunches.store.mute('p1');
  expect(await beside()).toEqual([['D-01', 'Na nuvem']]);
  decide(OFFLINE, HOSTING);
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(1);
});

/** A execução que o app põe na fila sozinho, na sessão da anterior. */
const automatic = () => {
  const session = deps.chat.latestSession('p1', 'arquitetura')!;
  const run = { projectId: 'p1', stage: 'arquitetura', sessionId: session.id, provider: session.provider, skill: 'arquiteto', request: 'Corrija.', model: null, effort: null } as const;
  return deps.chat.createRun(run).id;
};

it('cancelar a revisão que ainda está na fila liga o palpite, sem segurar o cancelamento', async () => {
  const runId = await architecture(['Na nuvem']);
  decide(OFFLINE, HOSTING);
  const review = automatic();
  await linkHunches(deps, runId, 'p1');
  expect(claude.asks).toHaveLength(1);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  claude.ask = async function* () {
    await held;
    yield { type: 'texto', text: '[{"pergunta":"P1","decisao":"D-01"}]' };
    yield { type: 'fim' };
  };
  await cancelRun(deps, review);
  expect(deps.chat.getRun(review)!.state).toBe('cancelado');
  const shown = beside();
  release();
  expect(await shown).toEqual([['D-01', 'Na nuvem']]);
});

it('cancelar na fila o pedido da própria pessoa não manda a ligação: o provedor dele pode ser outro', async () => {
  await architecture(['Na nuvem']);
  decide(OFFLINE, HOSTING);
  const asked = generate();
  await cancelRun(deps, asked);
  await linkingHunches('p1');
  expect(claude.asks).toHaveLength(1);
});

it('a ligação que falha não derruba o cancelamento', async () => {
  await architecture(['Na nuvem']);
  const review = automatic();
  deps.hunches.store.asked = () => {
    throw new Error('banco ocupado');
  };
  await expect(cancelRun(deps, review)).resolves.toBeUndefined();
  expect(deps.chat.getRun(review)!.state).toBe('cancelado');
});
