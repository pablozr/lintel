import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CONSENT_VERSION, hunchChannels, type ProviderId, type RunEvent } from '../../../../shared/contracts';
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
import type { ConsentRecord, WorkflowDeps } from '../ports';
import { answerHunch } from './answer-hunch';
import { askHunches } from './ask-hunches';
import { runAgent } from './run-agent';
import { sendMessage } from './send-message';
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
    workspace: new GitWorkspace(),
    projectDir: () => dir,
    approved: async () => approved,
    skills: new SkillFiles(join(__dirname, '..', 'skills')),
    prefs: { get: () => ({ defaultProvider: 'claude', stageProviders: {} }), set: (s) => s, consents: () => consents, acceptConsent: () => undefined },
    queue: { enqueue: () => `job-${++runs}`, cancel: async () => undefined },
    checks: { afterRun: async () => ({ written: [], problems: [], reviewFindings: null, next: null }) },
    redaction: new SqliteRedactionStore(db, async () => names),
    redactedCopy: new GitRedactedCopy(join(base, 'ocultos')),
    hunches: { enabled: () => enabled, store: new SqliteHunchStore(db) },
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

it('a tela lê só o que foi respondido no projeto, e nada com a opção desligada ou depois de apagar', async () => {
  const answered = (id: string) => channels().get(hunchChannels.answered)!(null, id);
  expect(answered('p1')).toEqual([]);
  const runId = generate();
  await ask();
  answerHunch(deps, runId, WHERE[0], 'Na nuvem');
  answerHunch(deps, runId, DOWN[0], null);
  expect(answered('p1')).toEqual([{ question: WHERE[0], options: WHERE[1], answer: 'Na nuvem' }]);
  expect(answered('p2')).toEqual([]);
  enabled = false;
  expect(answered('p1')).toEqual([]);
  enabled = true;
  deps.hunches.store.clear();
  expect(answered('p1')).toEqual([]);
});

it('o canal recusa o que não é texto', () => {
  const handlers = channels();
  expect([...handlers.keys()].sort()).toEqual(Object.values(hunchChannels).sort());
  expect(() => handlers.get(hunchChannels.answer)!(null, 'r1', 'x?', 3)).toThrow();
  for (const channel of [hunchChannels.ask, hunchChannels.answered]) expect(() => handlers.get(channel)!(null, { id: 'p1' })).toThrow();
});
