import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONSENT_VERSION, type ProviderId, type RunEvent, type WorkflowSettings } from '../../../../shared/contracts';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo } from '../../../platform/git';
import { FakeAgent, type FakeStep } from '../adapters/fake-agent';
import { GitWorkspace } from '../adapters/git-workspace';
import { SkillFiles } from '../adapters/skill-files';
import { SqliteChatStore } from '../adapters/sqlite-chat-store';
import { ConsentRequired, manualEditsCommitMessage, RESUME_PROMPT, RunInProgress } from '../domain/run';
import type { AgentRunInput, ConsentRecord, RunCheckpoint, RunContext, StageCheckResult, WorkflowDeps } from '../ports';
import { cancelRun } from './cancel-run';
import { runAgent } from './run-agent';
import { sendMessage } from './send-message';

let dir: string;
let db: Database;
let deps: WorkflowDeps;
let events: RunEvent[];
let queued: string[];
let scripts: Record<ProviderId, (input: AgentRunInput) => FakeStep[]>;
let agents: Record<ProviderId, FakeAgent>;
let consents: Partial<Record<ProviderId, ConsentRecord>>;
let checks: StageCheckResult;

const accepted = { acceptedAt: '2026-12-17T10:00:00.000Z', version: CONSENT_VERSION };
const done: FakeStep = { type: 'fim' };

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-run-'));
  const repo = new GitRepo(dir);
  await repo.init();
  writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Portal\n');
  await repo.commitAll('projeto: cria');

  db = openDatabase(':memory:');
  db.prepare("INSERT INTO projects (id, name, dir, created_at) VALUES ('p1', 'Portal', ?, '2026-12-17')").run(dir);
  events = [];
  queued = [];
  checks = { written: [], problems: [], reviewFindings: null, next: null };
  consents = { claude: accepted, codex: accepted, opencode: accepted };
  scripts = { claude: () => [done], codex: () => [done], opencode: () => [done] };
  agents = {
    claude: new FakeAgent('claude', (input) => scripts.claude(input)),
    codex: new FakeAgent('codex', (input) => scripts.codex(input)),
    opencode: new FakeAgent('opencode', (input) => scripts.opencode(input)),
  };
  let settings: WorkflowSettings = { defaultProvider: 'claude', stageProviders: {} };
  deps = {
    agents,
    chat: new SqliteChatStore(db),
    workspace: new GitWorkspace(),
    projectDir: () => dir,
    skills: new SkillFiles(join(__dirname, '..', 'skills')),
    prefs: {
      get: () => settings,
      set: (next) => (settings = next),
      consents: () => consents,
      acceptConsent: (provider, record) => (consents[provider] = record),
    },
    queue: { enqueue: (runId) => (queued.push(runId), `job-${runId}`), cancel: async () => undefined },
    checks: { afterRun: async () => checks },
    emit: (event) => events.push(event),
    clock: { now: () => '2026-12-17T10:00:00.000Z' },
  };
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function context(checkpoint: RunCheckpoint | null = null, controller = new AbortController()) {
  const saved: RunCheckpoint[] = [];
  const ctx: RunContext = { checkpoint, save: (next) => saved.push(next), signal: controller.signal };
  return { ctx, saved, controller };
}

/** Manda a mensagem e roda o job que ela enfileirou. */
async function send(text: string, provider: ProviderId = 'claude', checkpoint: RunCheckpoint | null = null, skill = 'eco') {
  sendMessage(deps, { projectId: 'p1', stage: 'ata', text, provider, skill });
  const runId = queued.at(-1)!;
  const run = context(checkpoint);
  await runAgent(deps, runId, run.ctx);
  return { runId, ...run, record: deps.chat.getRun(runId)! };
}

/** Espera o falso escrever o primeiro arquivo. */
async function untilWritten() {
  for (let i = 0; i < 200 && !events.some((e) => e.event.type === 'arquivo-alterado'); i++)
    await new Promise((resolve) => setTimeout(resolve, 25));
}

const write = (path: string, content = 'x\n'): FakeStep => ({ type: 'escrever', path, content });
const messages = () => deps.chat.messages('p1', 'ata');
const log = async () => (await new GitRepo(dir).log()).map((c) => c.message);

describe('runAgent', () => {
  it('commita o que a execução escreveu na pasta da etapa e guarda o diff na mensagem', async () => {
    scripts.claude = () => [{ type: 'texto', text: 'Escrevi ' }, { type: 'texto', text: 'ata/eco.md.' }, write('ata/eco.md', '# Eco\n'), done];
    const { record, saved } = await send('faça o eco');

    expect(record.state).toBe('pronto');
    expect((await log())[0]).toBe('ata: eco via claude');
    const answer = messages().find((m) => m.role === 'agente')!;
    expect(answer.text).toBe('Escrevi ata/eco.md.');
    expect(answer.files).toEqual(['ata/eco.md']);
    expect(answer.diff).toContain('+# Eco');
    expect(answer.commit).toBeTruthy();
    expect(saved).toEqual([{ providerSession: 'claude-1' }]);
    expect(events.map((e) => e.event.type)).toEqual(['estado', 'texto', 'texto', 'arquivo-alterado', 'estado', 'fim']);
  });

  it('desfaz o que caiu fora da pasta da etapa e termina com erro mostrando o arquivo', async () => {
    scripts.claude = () => [write('ata/eco.md'), write('fora.md'), write('requisitos/r.md'), done];
    const { record } = await send('faça o eco');

    expect(record.state).toBe('erro');
    expect(record.error).toContain('fora.md');
    expect(record.error).toContain('requisitos/r.md');
    expect(existsSync(join(dir, 'fora.md'))).toBe(false);
    expect(existsSync(join(dir, 'requisitos', 'r.md'))).toBe(false);
    expect((await log())[0]).toBe('ata: eco via claude');
    expect(messages().at(-1)).toMatchObject({ role: 'erro' });
  });

  it('termina com erro quando o provedor barrou uma escrita fora do escopo', async () => {
    scripts.claude = () => [{ type: 'bloqueado', path: 'fora.md' }, done];
    const { record } = await send('faça o eco');
    expect(record.state).toBe('erro');
    expect(record.error).toContain('fora.md');
  });

  it('cancelar para o provedor e desfaz o que a execução tinha mudado', async () => {
    scripts.claude = () => [write('ata/meio.md'), { type: 'esperar-cancelar' }];
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'faça', provider: 'claude', skill: 'eco' });
    const { ctx, controller } = context();
    const running = runAgent(deps, queued[0]!, ctx);
    await untilWritten();
    controller.abort('cancelar');
    await running;

    expect(deps.chat.getRun(queued[0]!)?.state).toBe('cancelado');
    expect(existsSync(join(dir, 'ata', 'meio.md'))).toBe(false);
    expect(messages().at(-1)?.text).toContain('cancelada');
  });

  it('pausar deixa tudo como está e o job retoma na sessão do provedor', async () => {
    scripts.claude = () => [write('ata/meio.md'), { type: 'esperar-cancelar' }];
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'faça', provider: 'claude', skill: 'eco' });
    const runId = queued[0]!;
    const first = context();
    const running = runAgent(deps, runId, first.ctx);
    await untilWritten();
    first.controller.abort('pausar');
    await running;
    expect(deps.chat.getRun(runId)?.state).toBe('rodando');
    expect(existsSync(join(dir, 'ata', 'meio.md'))).toBe(true);

    // O app reabre: a fila roda o job de novo com o checkpoint salvo.
    scripts.claude = () => [write('ata/fim.md'), done];
    await runAgent(deps, runId, context(first.saved.at(-1)!).ctx);

    expect(agents.claude.runs[1]).toMatchObject({ resume: 'claude-1', prompt: RESUME_PROMPT, loadSkill: false });
    expect(deps.chat.getRun(runId)?.state).toBe('pronto');
    expect(messages().find((m) => m.role === 'agente')?.files.sort()).toEqual(['ata/fim.md', 'ata/meio.md']);
    expect(await log()).not.toContain(manualEditsCommitMessage);
  });

  it('junta o raciocínio em stream e grava na mensagem com o tempo até o último pedaço', async () => {
    let tick = 0;
    deps.clock = { now: () => new Date(Date.UTC(2026, 11, 17, 10, 0, tick++)).toISOString() };
    scripts.claude = () => [
      { type: 'pensamento', text: 'Ler a pasta' },
      { type: 'pensamento', text: ' primeiro.' },
      { type: 'texto', text: 'Pronto.' },
      done,
    ];
    await send('pense');

    const answer = messages().find((m) => m.role === 'agente')!;
    expect(answer.thinking).toEqual({ text: 'Ler a pasta primeiro.', ms: 2000 });
    expect(events.filter((e) => e.event.type === 'pensamento').map((e) => e.event)).toEqual([
      { type: 'pensamento', text: 'Ler a pasta' },
      { type: 'pensamento', text: ' primeiro.' },
    ]);
  });

  it('sem raciocínio, a mensagem fica sem ele', async () => {
    scripts.claude = () => [{ type: 'texto', text: 'Oi' }, done];
    await send('oi');
    expect(messages().find((m) => m.role === 'agente')!.thinking).toBeNull();
  });

  it('a segunda mensagem continua a mesma sessão do provedor', async () => {
    await send('primeira');
    await send('segunda');
    expect(agents.claude.runs.map((r) => [r.resume, r.prompt, r.loadSkill])).toEqual([
      [null, 'primeira', true],
      ['claude-1', 'segunda', false],
    ]);
  });

  it('o modelo e o raciocínio escolhidos chegam ao provedor; sem escolha, vão null', async () => {
    scripts.claude = () => [{ type: 'texto', text: 'Oi' }, done];
    await send('padrão');
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'fundo', provider: 'claude', skill: 'eco', model: 'opus', effort: 'max' });
    await runAgent(deps, queued.at(-1)!, context().ctx);
    expect(agents.claude.runs.map((r) => [r.model, r.effort])).toEqual([
      [null, null],
      ['opus', 'max'],
    ]);
    // A resposta guarda o modelo, para a conversa mostrar quem respondeu.
    expect(messages().filter((m) => m.role === 'agente').map((m) => m.model)).toEqual([null, 'opus']);
  });

  it('trocar de skill na mesma sessão carrega a skill nova', async () => {
    await send('primeira');
    await send('segunda', 'claude', null, 'fora');
    expect(agents.claude.runs.map((r) => [r.resume, r.skill.name, r.loadSkill])).toEqual([
      [null, 'eco', true],
      ['claude-1', 'fora', true],
    ]);
  });

  it('trocar de provedor começa uma sessão nova com o repasse da conversa', async () => {
    scripts.claude = () => [{ type: 'texto', text: 'O projeto se chama Portal.' }, write('ata/eco.md'), done];
    await send('qual o nome?');
    await send('repita o nome', 'codex');

    const handoff = agents.codex.runs[0]!;
    expect(handoff.resume).toBeNull();
    expect(handoff.prompt).toContain('O projeto se chama Portal.');
    expect(handoff.prompt).toContain('ata/eco.md');
    expect(handoff.prompt).toContain('repita o nome');
    expect(messages().some((m) => m.role === 'sistema' && m.text.includes('Claude Code para Codex'))).toBe(true);
  });

  it('erro do provedor desfaz as mudanças', async () => {
    scripts.claude = () => [write('ata/eco.md'), { type: 'erro', message: 'sem créditos' }];
    const { record } = await send('faça');
    expect(record).toMatchObject({ state: 'erro', error: 'sem créditos' });
    expect(existsSync(join(dir, 'ata', 'eco.md'))).toBe(false);
  });

  it('commita edições feitas fora do app antes de rodar, para não misturar', async () => {
    writeFileSync(join(dir, 'notas.md'), 'minha nota');
    scripts.claude = () => [write('ata/eco.md'), done];
    await send('faça');
    expect(await log()).toEqual(['ata: eco via claude', manualEditsCommitMessage, 'projeto: cria']);
    expect(readFileSync(join(dir, 'notas.md'), 'utf8')).toBe('minha nota');
    expect(readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8')).toContain('/.claude/');
  });
});

describe('sendMessage e cancelRun', () => {
  it('pede o aviso de dados antes do primeiro uso do provedor', () => {
    consents = {};
    expect(() => sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'oi', provider: 'claude', skill: 'eco' })).toThrow(
      ConsentRequired,
    );
  });

  it('não aceita outra mensagem com uma execução ativa, e cancelar na fila libera a thread', async () => {
    const input = { projectId: 'p1', stage: 'ata' as const, text: 'oi', provider: 'claude' as const, skill: 'eco' };
    sendMessage(deps, input);
    expect(() => sendMessage(deps, input)).toThrow(RunInProgress);

    await cancelRun(deps, queued[0]!);
    expect(deps.chat.getRun(queued[0]!)?.state).toBe('cancelado');
    expect(() => sendMessage(deps, input)).not.toThrow();
  });
});

describe('volta de revisão dos requisitos', () => {
  const thread = () => deps.chat.messages('p1', 'requisitos');
  const notices = () => thread().filter((m) => m.role === 'sistema').map((m) => m.text);

  /** Roda a execução que está na fila, com o falso escrevendo o arquivo da skill dela. */
  async function runQueued(findings: number | null = null, problems: string[] = []) {
    const runId = queued.at(-1)!;
    const skill = deps.chat.getRun(runId)!.skill;
    scripts.claude = () => [write(skill === 'revisor' ? 'requisitos/revisao.md' : 'requisitos/requisitos.yaml', `${queued.length}\n`), done];
    checks = { written: [], problems, reviewFindings: findings, next: null };
    await runAgent(deps, runId, context().ctx);
    return deps.chat.getRun(runId)!;
  }

  it('revisor depois do autor, correção quando ele acha problema, e para em 2 voltas', async () => {
    sendMessage(deps, { projectId: 'p1', stage: 'requisitos', text: 'Gere os requisitos', provider: 'claude', skill: 'requisitos' });
    expect((await runQueued()).state).toBe('pronto');
    const review1 = deps.chat.getRun(queued.at(-1)!)!;
    expect(review1.skill).toBe('revisor');
    expect(review1.sessionId).toBe(deps.chat.getRun(queued[0]!)!.sessionId);

    await runQueued(2, ['RF-01: Sem critério de aceite.']);
    const fix1 = deps.chat.getRun(queued.at(-1)!)!;
    expect(fix1.skill).toBe('requisitos');
    expect(fix1.request).toContain('RF-01: Sem critério de aceite.');

    await runQueued();
    expect(deps.chat.getRun(queued.at(-1)!)!.skill).toBe('revisor');
    await runQueued(1);
    expect(deps.chat.getRun(queued.at(-1)!)!.skill).toBe('requisitos');
    const before = queued.length;
    await runQueued(null, ['RN-02: Sem origem.']);

    expect(queued.length).toBe(before);
    expect(notices()).toEqual([
      'Revisão automática, volta 1 de 2.',
      'A revisão achou 3 pontos. Correção automática, volta 1 de 2.',
      'Revisão automática, volta 2 de 2.',
      'A revisão achou 1 ponto. Correção automática, volta 2 de 2.',
      'Fim das 2 voltas de revisão. O que sobrou fica para você decidir aqui no chat.',
      'A checagem automática achou 1 problema:\n- RN-02: Sem origem.',
    ]);
    expect((await log()).filter((m) => m.startsWith('requisitos:'))).toHaveLength(5);
  });

  it('revisão sem problema encerra a volta', async () => {
    sendMessage(deps, { projectId: 'p1', stage: 'requisitos', text: 'Gere os requisitos', provider: 'claude', skill: 'requisitos' });
    await runQueued();
    const before = queued.length;
    await runQueued(0);
    expect(queued.length).toBe(before);
    expect(notices().at(-1)).toBe('A revisão não achou problemas.');
  });

  it('autor que não mudou o yaml não chama o revisor', async () => {
    sendMessage(deps, { projectId: 'p1', stage: 'requisitos', text: 'O que falta?', provider: 'claude', skill: 'requisitos' });
    scripts.claude = () => [{ type: 'texto', text: 'Nada.' }, done];
    await runAgent(deps, queued.at(-1)!, context().ctx);
    expect(queued).toHaveLength(1);
    expect(notices()).toEqual([]);
  });
});

describe('correção automática da arquitetura', () => {
  const notices = () => deps.chat.messages('p1', 'arquitetura').filter((m) => m.role === 'sistema').map((m) => m.text);

  async function runQueued(problems: string[]) {
    scripts.claude = () => [write('arquitetura/diagrama.mmd', `${queued.length}\n`), done];
    checks = { written: [], problems, reviewFindings: null, next: null };
    await runAgent(deps, queued.at(-1)!, context().ctx);
  }
  const ask = () => sendMessage(deps, { projectId: 'p1', stage: 'arquitetura', text: 'Proponha', provider: 'claude', skill: 'arquiteto' });

  it('devolve os erros ao arquiteto no máximo 2 vezes', async () => {
    ask();
    await runQueued(['linha 3: seta sem rótulo.']);
    expect(deps.chat.getRun(queued.at(-1)!)).toMatchObject({ skill: 'arquiteto' });
    expect(deps.chat.getRun(queued.at(-1)!)!.request).toContain('- linha 3: seta sem rótulo.');
    await runQueued(['a', 'b']);
    await runQueued(['c']);
    expect(queued).toHaveLength(3);
    expect(notices()).toEqual([
      'A checagem automática achou 1 erro. Correção automática, volta 1 de 2.',
      'A checagem automática achou 2 erros. Correção automática, volta 2 de 2.',
      'A checagem automática achou 1 problema:\n- c',
    ]);
  });

  it('sem erro, para na primeira', async () => {
    ask();
    await runQueued([]);
    expect(queued).toHaveLength(1);
    expect(notices()).toEqual([]);
  });
});

describe('das ADRs ao roadmap', () => {
  const notices = () => deps.chat.messages('p1', 'roadmap').filter((m) => m.role === 'sistema').map((m) => m.text);

  async function runQueued(file: string, result: Partial<StageCheckResult>) {
    scripts.claude = () => [write(file, `${queued.length}\n`), done];
    checks = { written: [], problems: [], reviewFindings: null, next: null, ...result };
    await runAgent(deps, queued.at(-1)!, context().ctx);
    return deps.chat.getRun(queued.at(-1)!)!;
  }
  const ask = () => sendMessage(deps, { projectId: 'p1', stage: 'roadmap', text: 'Escreva', provider: 'claude', skill: 'adr' });

  it('corrige as ADRs, chama a skill roadmap e devolve a ela os erros dela', async () => {
    ask();
    expect((await runQueued('adr/adrs.yaml', { problems: ['D-02: nenhuma ADR registra esta decisão.'] })).skill).toBe('adr');
    const next = await runQueued('adr/adrs.yaml', { next: { skill: 'roadmap', problems: [] } });
    expect(next.skill).toBe('roadmap');
    const fix = await runQueued('roadmap/roadmap.yaml', { problems: ['RF-02: nenhuma fase entrega este requisito.'] });
    expect(fix).toMatchObject({ skill: 'roadmap' });
    expect(fix.request).toContain('- RF-02');
    await runQueued('roadmap/roadmap.yaml', {});
    expect(queued).toHaveLength(4);
    expect(notices()).toEqual([
      'A checagem automática achou 1 erro. Correção automática, volta 1 de 2.',
      'Em seguida, a skill roadmap continua a etapa.',
      'A checagem automática achou 1 erro. Correção automática, volta 1 de 2.',
    ]);
  });

  it('uma pergunta que não muda as ADRs não chama a skill seguinte', async () => {
    ask();
    scripts.claude = () => [{ type: 'texto', text: 'Nada.' }, done];
    checks = { ...checks, next: { skill: 'roadmap', problems: [] } };
    await runAgent(deps, queued.at(-1)!, context().ctx);
    expect(queued).toHaveLength(1);
  });
});
