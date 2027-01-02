import { spawn } from 'node:child_process';
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSION, type ProviderId, type RunEvent, type WorkflowSettings } from '../../../../shared/contracts';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo, IgnoredNotice } from '../../../platform/git';
import { FakeAgent, type FakeStep } from '../adapters/fake-agent';
import { GitCodeSource } from '../adapters/git-code-source';
import { GitWorkspace } from '../adapters/git-workspace';
import { GitRedactedCopy } from '../adapters/git-redacted-copy';
import { SkillFiles } from '../adapters/skill-files';
import { SqliteChatStore } from '../adapters/sqlite-chat-store';
import { SqliteHunchStore } from '../adapters/sqlite-hunch-store';
import { SqliteRedactionStore } from '../adapters/sqlite-redaction-store';
import { TempCodeWorkspace } from '../adapters/temp-code-workspace';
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
let hiddenNames: string[] | null;

const accepted = { acceptedAt: '2026-12-17T10:00:00.000Z', version: CONSENT_VERSION };
const done: FakeStep = { type: 'fim' };

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-run-'));
  hiddenNames = null;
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
    workspace: new GitWorkspace({ check: async () => undefined }),
    projectDir: () => dir,
    approved: async () => true,
    skills: new SkillFiles(join(__dirname, '..', 'skills')),
    prefs: {
      get: () => settings,
      set: (next) => (settings = next),
      consents: () => consents,
      acceptConsent: (provider, record) => (consents[provider] = record),
    },
    queue: { enqueue: (runId) => (queued.push(runId), `job-${runId}`), cancel: async () => undefined },
    checks: { afterRun: async () => checks },
    redaction: new SqliteRedactionStore(db, async () => hiddenNames),
    hunches: { enabled: () => false, store: new SqliteHunchStore(db), readDecisions: () => [] },
    redactedCopy: new GitRedactedCopy(`${dir}-ocultos`),
    code: {
      links: { get: () => null, set: () => undefined },
      source: new GitCodeSource(),
      workspace: new TempCodeWorkspace(`${dir}-codigo`),
      approvals: { get: async () => null, approve: async () => undefined },
      chooseFolder: async () => null,
      privateDirs: () => [],
    },
    emit: (event) => events.push(event),
    clock: { now: () => '2026-12-17T10:00:00.000Z' },
  };
});

afterEach(async () => {
  db.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  await rm(`${dir}-ocultos`, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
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

  it('com a pasta da etapa ignorada, a execução termina pronta e a pessoa é avisada', async () => {
    writeFileSync(join(dir, '.gitignore'), 'ata/\n');
    await new GitRepo(dir).commitAll('ignora a ata');
    const shown: string[] = [];
    deps.workspace = new GitWorkspace(new IgnoredNotice((text) => shown.push(text)));
    scripts.claude = () => [write('ata/eco.md'), done];
    const { record } = await send('faça o eco');

    expect(record.state).toBe('pronto');
    expect((await log())[0]).toBe('ignora a ata');
    expect(shown).toEqual([expect.stringContaining('“ata/eco.md”')]);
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

  it('checagem que falha não deixa no disco o que saiu do escopo, e a mensagem cita tudo', async () => {
    mkdirSync(join(dir, 'ata'));
    writeFileSync(join(dir, 'ata', 'r1.md'), 'original\n');
    deps.checks.afterRun = async () => {
      writeFileSync(join(dir, 'atrasado.md'), 'x');
      throw new Error('Não deu para ler requisitos/requisitos.yaml.');
    };
    scripts.claude = () => [write('requisitos/requisitos.yaml'), write('ata/r1.md', 'mexida\n'), { type: 'bloqueado', path: 'barrado.md' }, done];
    sendMessage(deps, { projectId: 'p1', stage: 'requisitos', text: 'faça', provider: 'claude', skill: 'eco' });
    await runAgent(deps, queued.at(-1)!, context().ctx);

    const { state, error } = deps.chat.getRun(queued.at(-1)!)!;
    expect(state).toBe('erro');
    for (const part of ['Não deu para ler', 'ficaram na pasta, sem commit', 'ata/r1.md', 'atrasado.md', 'barrado.md'])
      expect(error).toContain(part);
    // Com autocrlf, o git devolve o arquivo com CRLF.
    expect(readFileSync(join(dir, 'ata', 'r1.md'), 'utf8').trim()).toBe('original');
    expect(existsSync(join(dir, 'atrasado.md'))).toBe(false);
    expect(existsSync(join(dir, 'requisitos', 'requisitos.yaml'))).toBe(true);

    const before = (await new GitRepo(dir).log())[0]!.hash;
    scripts.claude = () => [done];
    deps.checks.afterRun = async () => checks;
    await send('de novo');
    expect(await new GitRepo(dir).diff(before, 'HEAD', ['ata', 'atrasado.md'])).toBe('');
  });

  it('checagem que falha sem nada fora do escopo avisa que as mudanças ficaram sem commit', async () => {
    deps.checks.afterRun = async () => {
      throw new Error('a checagem quebrou');
    };
    scripts.claude = () => [write('ata/x.md'), done];
    const { record } = await send('faça');

    expect(record.error).toContain('a checagem quebrou');
    expect(record.error).toContain('ficaram na pasta, sem commit');
    expect(record.error).not.toContain('fora da pasta');
    expect(existsSync(join(dir, 'ata', 'x.md'))).toBe(true);
    expect((await log()).some((message) => message.startsWith('ata:'))).toBe(false);
  });

  it('desfazer que falha junta o erro dele ao da checagem', async () => {
    deps.checks.afterRun = async () => {
      throw new Error('a checagem quebrou');
    };
    deps.workspace.discard = async () => {
      throw new Error('o git travou');
    };
    scripts.claude = () => [write('fora.md'), write('ata/x.md'), done];
    const { record } = await send('faça');
    for (const part of ['a checagem quebrou', 'o git travou', 'não terminou', 'fora.md', 'sem commit']) expect(record.error).toContain(part);
    expect(record.error).not.toContain('isso foi desfeito');
  });

  it('desfazer que falha seguido de leitura que falha não diz que desfez', async () => {
    deps.workspace.discard = async () => {
      const changedFiles = deps.workspace.changedFiles.bind(deps.workspace);
      deps.workspace.changedFiles = async () => {
        deps.workspace.changedFiles = changedFiles;
        throw new Error('a leitura travou');
      };
      throw new Error('o git travou');
    };
    scripts.claude = () => [write('fora.md'), done];
    const { record } = await send('faça');
    for (const part of ['não terminou', 'Confira: fora.md', 'a leitura travou']) expect(record.error).toContain(part);
    expect(record.error).not.toContain('isso foi desfeito');
    expect(existsSync(join(dir, 'fora.md'))).toBe(true);
  });

  it('checagem que falha sem mudança na etapa não diz que ficou algo na pasta', async () => {
    deps.checks.afterRun = async () => {
      throw new Error('a checagem quebrou');
    };
    const { record } = await send('faça');
    expect(record.error).toBe('A checagem da etapa falhou: a checagem quebrou');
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

  it('avisa quando cancelar não conseguiu desfazer o que o agente mudou', async () => {
    mkdirSync(join(dir, 'ata'), { recursive: true });
    writeFileSync(join(dir, 'ata', 'meio.md'), 'da pessoa\n');
    await new GitRepo(dir).commitAll('ata');
    scripts.claude = () => [write('ata/meio.md', 'do agente\n'), { type: 'esperar-cancelar' }];
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'faça', provider: 'claude', skill: 'eco' });
    const { ctx, controller } = context();
    const running = runAgent(deps, queued[0]!, ctx);
    await untilWritten();
    // Sobra de um git interrompido: o `restore` falha.
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    controller.abort('cancelar');
    await running;

    expect(readFileSync(join(dir, 'ata', 'meio.md'), 'utf8')).toBe('do agente\n');
    expect(messages().at(-1)?.text).toMatch(/index\.lock|desfazer/);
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
    const readHistory = vi.spyOn(deps.chat, 'messages');
    const readPrevious = vi.spyOn(deps.chat, 'previousRunId');
    await runAgent(deps, runId, context(first.saved.at(-1)!).ctx);

    expect(readHistory).not.toHaveBeenCalled();
    expect(readPrevious).not.toHaveBeenCalled();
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
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'segunda', provider: 'claude', skill: 'eco' });
    const readHistory = vi.spyOn(deps.chat, 'messages');
    await runAgent(deps, queued.at(-1)!, context().ctx);
    expect(readHistory).not.toHaveBeenCalled();
    expect(agents.claude.runs.map((r) => [r.resume, r.prompt, r.loadSkill])).toEqual([
      [null, 'primeira', true],
      ['claude-1', 'segunda', false],
    ]);
  });

  it('usa a última execução da etapa, mesmo sem mensagem do usuário e se veio de outra sessão com a mesma skill', async () => {
    const first = await send('primeira');
    const other = deps.chat.createSession('p1', 'ata', 'codex');
    const last = deps.chat.createRun({ ...first.record, sessionId: other.id, provider: 'codex' });
    const user = messages()[0]!;
    deps.chat.addMessage('p1', 'ata', { ...user, runId: null });
    deps.chat.addMessage('p1', 'ata', { ...user, role: 'agente', runId: last.id, diff: 'x'.repeat(200_000) });
    deps.chat.addMessage('p1', 'requisitos', user);
    db.exec("INSERT INTO projects (id, name, dir, created_at) VALUES ('p2', 'Outro', 'outro', '2026-12-17')");
    deps.chat.addMessage('p2', 'ata', user);
    const current = deps.chat.createRun(first.record);
    deps.chat.addMessage('p1', 'ata', { ...user, runId: current.id });
    const expected = messages().reverse().find((m) => m.runId && m.runId !== current.id);
    expect(expected?.runId).toBe(last.id);
    expect(deps.chat.previousRunId('p1', 'ata', current.id)).toBe(expected?.runId);
    expect(deps.chat.previousRunId('p2', 'ata', first.runId)).toBeNull();
    await runAgent(deps, current.id, context().ctx);
    expect(agents.claude.runs[1]).toMatchObject({ resume: 'claude-1', loadSkill: true });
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

  it('desfaz uma escrita parcial se o stream fecha sem fim', async () => {
    scripts.claude = () => [write('ata/parcial.md'), { type: 'texto', text: 'Comecei' }];
    const { record } = await send('faça');
    expect(record.state).toBe('erro');
    expect(record.error).toContain('interrompeu');
    expect(existsSync(join(dir, 'ata', 'parcial.md'))).toBe(false);
    expect(await log()).toEqual(['projeto: cria']);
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

    expect(agents.claude.runs.map((r) => [r.skill.name, r.loadSkill])).toEqual([
      ['requisitos', true], ['revisor', true], ['requisitos', true], ['revisor', true], ['requisitos', true],
    ]);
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

  it('a skill cobertura volta uma vez com o erro da checagem, sem chamar o revisor', async () => {
    sendMessage(deps, { projectId: 'p1', stage: 'requisitos', text: 'Procure', provider: 'claude', skill: 'cobertura' });
    const run = async (problems: string[]) => {
      scripts.claude = () => [write('requisitos/cobertura.yaml', `${queued.length}\n`), done];
      checks = { written: [], problems, reviewFindings: null, next: null };
      await runAgent(deps, queued.at(-1)!, context().ctx);
    };
    await run(['fala que não existe']);
    expect(queued.map((id) => deps.chat.getRun(id)!.skill)).toEqual(['cobertura', 'cobertura']);
    await run(['fala que não existe']);
    expect(queued).toHaveLength(2);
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

  it.each([false, true])('barra requisitos sem aprovação atual, ocultação %s', async (hide) => {
    hiddenNames = hide ? ['Ana'] : null;
    deps.approved = async (path, stage) => path !== dir || stage !== 'requisitos';
    ask();
    await runQueued([]);
    expect(deps.chat.getRun(queued.at(-1)!)?.error).toContain('Aprove a versão atual de Requisitos');
    expect(agents.claude.runs).toHaveLength(0);
    expect(await log()).toEqual(['projeto: cria']);
  });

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

describe('dados pessoais ocultos', () => {
  const SECRETS = ['Ana', 'Souza', '529.982.247-25', '98765-4321', 'ana@empresa.com'];
  const SPEECH = 'Ana Souza: meu CPF é 529.982.247-25, ligue no (11) 98765-4321 ou escreva para ana@empresa.com.\n';

  /** Tudo o que o provedor recebeu ou podia ler na pasta em que rodou, inclusive o histórico do git. */
  async function seen(run: AgentRunInput) {
    const files = readdirSync(run.cwd, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.includes('.git'));
    // Antes do `await`: o agente pode apagar um deles em seguida.
    const texts = files.flatMap((f) => [f.name, readFileSync(join(f.parentPath, f.name), 'utf8')]);
    const history = await new GitRepo(run.cwd).diff(null, 'HEAD', ['.']);
    return [run.prompt, history, ...texts].join('\n');
  }

  beforeEach(() => {
    hiddenNames = ['Ana Souza'];
    mkdirSync(join(dir, 'reunioes', 'r1'), { recursive: true });
    writeFileSync(join(dir, 'reunioes', 'r1', 'transcricao.md'), SPEECH);
    writeFileSync(join(dir, 'reunioes', 'r1', 'transcricao.json'), JSON.stringify({ segmentos: [{ texto: SPEECH, palavras: ['98765', '4321'] }] }));
    writeFileSync(join(dir, 'reunioes', 'r1', 'ana-souza.md'), 'Notas da Ana');
    writeFileSync(join(dir, 'logo.png'), Buffer.from([0x89, 0x50, 0, 1]));
  });

  it('nada do que o agente recebe traz os dados, e o documento volta com eles', async () => {
    let sight: Promise<string> | null = null;
    scripts.claude = (input) => {
      sight = seen(input);
      return [
        { type: 'pensamento', text: 'A PESSOA_OCULTA_1 pediu.' },
        { type: 'texto', text: 'Falei com PESSOA_OCU' },
        { type: 'texto', text: 'LTA_1' },
        { type: 'ferramenta', tool: { name: 'Read', detail: 'reunioes/r1/PESSOA_OCULTA_1.md', ok: true } },
        write('ata/r1.md', '# Ata\n\n- PESSOA_OCULTA_1 (CPF_OCULTO_1, TELEFONE_OCULTO_1, EMAIL_OCULTO_1)\n'),
        done,
      ];
    };
    const { record } = await send('Gere a ata do que a Ana Souza disse, CPF 529.982.247-25');

    const all = await sight!;
    for (const secret of SECRETS) expect(all.toLowerCase()).not.toContain(secret.toLowerCase());
    expect(all).toContain('PESSOA_OCULTA_1');
    expect(all).not.toContain('palavras');
    expect(record.state).toBe('pronto');
    expect(readFileSync(join(dir, 'ata', 'r1.md'), 'utf8')).toBe('# Ata\n\n- Ana Souza (529.982.247-25, (11) 98765-4321, ana@empresa.com)\n');
    const answer = messages().find((m) => m.role === 'agente')!;
    expect(answer.text).toBe('Falei com Ana Souza');
    expect(answer.thinking?.text).toBe('A Ana Souza pediu.');
    expect(answer.tools[0]?.detail).toMatch(/ana.souza\.md$/i);
    expect(answer.diff).toContain('+- Ana Souza');
    expect(messages().find((m) => m.role === 'sistema')?.text).toContain('logo.png');
    // O projeto não foi tocado fora da ata, e o git dele não tem marcador.
    expect(readFileSync(join(dir, 'reunioes', 'r1', 'transcricao.md'), 'utf8')).toBe(SPEECH);
    expect(await new GitRepo(dir).diff(null, 'HEAD', ['.'])).not.toContain('OCULT');
  });

  it('a conversa continua com os mesmos marcadores; mudar a lista começa outra sessão', async () => {
    await send('Fale da Ana Souza');
    await send('E a Bia?');
    hiddenNames = ['Bia', 'Ana Souza'];
    await send('E agora a Bia e a Ana Souza?');
    hiddenNames = null;
    await send('Ana Souza sem ocultar');

    const runs = agents.claude.runs;
    expect(runs.map((r) => r.resume)).toEqual([null, 'claude-1', null, null]);
    expect(runs[0]!.prompt).toContain('Fale da PESSOA_OCULTA_1\n');
    expect(runs[1]!.prompt).toBe('E a Bia?');
    expect(runs[2]!.prompt).toContain('E agora a PESSOA_OCULTA_2 e a PESSOA_OCULTA_1?');
    expect(runs[2]!.prompt).not.toMatch(/Bia|Ana/);
    expect(existsSync(runs[0]!.cwd)).toBe(false);
    expect(runs[3]).toMatchObject({ cwd: dir });
    expect(runs[3]!.prompt).toContain('Ana Souza sem ocultar');
  });

  it('o que o agente escreveu fora da etapa ou na transcrição não volta', async () => {
    scripts.claude = () => [write('fora.md'), write('ata/ok.md', 'ok\n'), done];
    const { record } = await send('faça');
    expect(record.error).toContain('fora.md');
    expect(existsSync(join(dir, 'fora.md'))).toBe(false);
    expect(readFileSync(join(dir, 'ata', 'ok.md'), 'utf8')).toBe('ok\n');

    sendMessage(deps, { projectId: 'p1', stage: 'reunioes', text: 'arrume', provider: 'claude', skill: 'eco' });
    scripts.claude = () => [write('reunioes/r1/transcricao.json', '{}'), done];
    await runAgent(deps, queued.at(-1)!, context().ctx);
    expect(deps.chat.getRun(queued.at(-1)!)?.error).toContain('reunioes/r1/transcricao.json');
    expect(readFileSync(join(dir, 'reunioes', 'r1', 'transcricao.json'), 'utf8')).toContain('palavras');
  });

  it('checagem que falha com dados ocultos cita o que não voltou da cópia e desfaz o que a checagem escreveu fora', async () => {
    deps.checks.afterRun = async () => {
      writeFileSync(join(dir, 'atrasado.md'), 'x');
      throw new Error('a checagem quebrou');
    };
    scripts.claude = () => [write('fora.md'), write('ata/ok.md', 'PESSOA_OCULTA_1'), done];
    const { record } = await send('faça');
    for (const part of ['a checagem quebrou', 'fora.md', 'atrasado.md']) expect(record.error).toContain(part);
    expect(existsSync(join(dir, 'fora.md')) || existsSync(join(dir, 'atrasado.md'))).toBe(false);
    expect(readFileSync(join(dir, 'ata', 'ok.md'), 'utf8')).toBe('Ana Souza');
  });

  it('erro não deixa nada no projeto, e pausar guarda o trabalho para retomar', async () => {
    scripts.claude = () => [write('ata/meio.md', 'PESSOA_OCULTA_1'), { type: 'erro', message: 'falhou com PESSOA_OCULTA_1' }];
    expect((await send('faça')).record.error).toBe('falhou com Ana Souza');
    expect(existsSync(join(dir, 'ata', 'meio.md'))).toBe(false);

    events.length = 0;
    scripts.claude = () => [write('ata/meio.md', 'PESSOA_OCULTA_1'), { type: 'esperar-cancelar' }];
    sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'faça', provider: 'claude', skill: 'eco' });
    const first = context();
    const running = runAgent(deps, queued.at(-1)!, first.ctx);
    await untilWritten();
    first.controller.abort('pausar');
    await running;
    expect(existsSync(join(dir, 'ata', 'meio.md'))).toBe(false);

    scripts.claude = () => [write('ata/fim.md'), done];
    await runAgent(deps, queued.at(-1)!, context(first.saved.at(-1)!).ctx);
    expect(agents.claude.runs.at(-1)).toMatchObject({ resume: 'claude-1', prompt: RESUME_PROMPT });
    expect(readFileSync(join(dir, 'ata', 'meio.md'), 'utf8')).toBe('Ana Souza');
    expect(existsSync(join(dir, 'ata', 'fim.md'))).toBe(true);
  });

  describe('com a pasta da etapa no .gitignore', () => {
    const ata = (name: string) => join(dir, 'ata', name);
    const put = (path: string, text: string) => {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    };
    const ignore = async (patterns = 'ata/\n') => {
      writeFileSync(join(dir, '.gitignore'), patterns);
      await new GitRepo(dir).commitAll('ignora');
    };

    const notices = () => messages().filter((m) => m.role === 'sistema').map((m) => m.text).join('\n');

    it('arquivo que o git ignora numa pasta que ele versiona (`*.tmp`) vira aviso, e a execução termina pronta', async () => {
      await ignore('*.tmp\n');
      scripts.claude = () => [write('ata/a.md', 'ok'), write('ata/x.tmp', 'lixo'), done];
      const { record } = await send('faça');
      expect(record).toMatchObject({ state: 'pronto', error: null });
      expect(notices()).toContain('ata/x.tmp');
      expect(readdirSync(join(dir, 'ata'))).toEqual(['a.md']);
      expect((await log())[0]).toBe('ata: eco via claude');
    });

    it.each(['ata', 'ata/sub'])('com outro repositório git em %s, o documento que a pessoa não versionou fica', async (nested) => {
      await ignore();
      put(`${nested}/a.md`, 'v1');
      const inner = new GitRepo(join(dir, nested));
      await inner.init();
      await inner.commitAll('v1');
      put(`${nested}/a.md`, 'da pessoa, sem commit');
      scripts.claude = () => [write(`${nested}/a.md`, 'do agente'), write(`${nested}/b.md`, 'do agente'), done];
      const { record } = await send('faça');
      expect(record.state).toBe('erro');
      expect(record.error).toContain(`${nested}/a.md`);
      expect(readFileSync(join(dir, nested, 'a.md'), 'utf8')).toBe('da pessoa, sem commit');
      expect(readFileSync(join(dir, nested, 'b.md'), 'utf8')).toBe('do agente');
    });

    it('o versionado que o git deixou de conferir (`skip-worktree`) conta como sem versão', async () => {
      put('ata/a.md', 'v1');
      await new GitRepo(dir).commitAll('base');
      await simpleGit(dir).raw(['update-index', '--skip-worktree', 'ata/a.md']);
      scripts.claude = () => (put('ata/a.md', 'da pessoa'), [write('ata/a.md', 'do agente'), done]);
      const { record } = await send('faça');
      expect(record.error).toContain('ata/a.md');
      expect(readFileSync(ata('a.md'), 'utf8')).toBe('da pessoa');
    });

    it('o que a pessoa grava depois da conferência, já na hora de trazer, não se perde', async () => {
      await ignore();
      put('ata/a.md', 'velho');
      const real = deps.redactedCopy.bringBack.bind(deps.redactedCopy);
      vi.spyOn(deps.redactedCopy, 'bringBack').mockImplementation((...args) => {
        for (const name of ['a', 'novo']) put(`ata/${name}.md`, 'da pessoa');
        return real(...args);
      });
      scripts.claude = () => [...['a', 'novo', 'outro'].map((name) => write(`ata/${name}.md`, 'do agente')), done];
      const { record } = await send('faça');
      for (const name of ['a', 'novo']) {
        expect(readFileSync(ata(`${name}.md`), 'utf8')).toBe('da pessoa');
        expect(record.error).toContain(`ata/${name}.md`);
      }
      expect(readFileSync(ata('outro.md'), 'utf8')).toBe('do agente');
    });

    describe('com uma junção que o agente criou na cópia', () => {
      let out: string;
      const outside = () => readdirSync(out).sort();
      beforeEach(() => {
        out = mkdtempSync(join(tmpdir(), 'lintel-fora-'));
        for (const name of ['a.md', 'x.bin']) writeFileSync(join(out, name), 'de fora');
      });
      afterEach(() => rm(out, { recursive: true, force: true }));
      const link = (input: AgentRunInput, path: string) => {
        rmSync(join(input.cwd, path), { recursive: true, force: true });
        mkdirSync(dirname(join(input.cwd, path)), { recursive: true });
        symlinkSync(out, join(input.cwd, path), 'junction');
      };

      it.each(['ata/\n', 'nada/\n'])('nada entra por ela, o que ela cobriu não é apagado, e a execução seguinte não mexe lá fora: %j', async (patterns) => {
        await ignore(patterns);
        put('ata/velha/a.md', 'da pessoa');
        scripts.claude = (input) => {
          link(input, 'ata/velha');
          link(input, 'ata/PESSOA_OCULTA_1');
          return [write('ata/ok.md', 'ok'), done];
        };
        const { record } = await send('faça');
        expect(record.state).toBe('erro');
        for (const path of ['ata/velha', 'ata/Ana Souza']) expect(record.error).toContain(path);
        expect(readdirSync(join(dir, 'ata')).sort()).toEqual(['ok.md', 'velha']);
        expect(readFileSync(ata('velha/a.md'), 'utf8')).toBe('da pessoa');

        scripts.claude = (input) => {
          expect(readFileSync(join(input.cwd, 'ata/velha/a.md'), 'utf8')).toBe('da pessoa');
          return [done];
        };
        expect((await send('de novo')).record.state).toBe('pronto');
        expect(outside()).toEqual(['a.md', 'x.bin']);
        expect(readFileSync(join(out, 'a.md'), 'utf8')).toBe('de fora');
      });

      it('nem no lugar da pasta da etapa, e a execução que falhou também não mexe lá fora', async () => {
        await ignore('nada/\n');
        put('ata/a.md', 'da pessoa');
        scripts.claude = (input) => (link(input, 'ata'), [done]);
        expect((await send('faça')).record.error).toContain('ata');
        expect(readFileSync(ata('a.md'), 'utf8')).toBe('da pessoa');

        for (const end of [{ type: 'erro', message: 'caiu' }, done] as FakeStep[]) {
          scripts.claude = (input) => (link(input, 'ata/nova'), link(input, 'solta'), [end]);
          expect((await send('faça')).record.state).toBe('erro');
          expect(outside()).toEqual(['a.md', 'x.bin']);
        }
        expect(existsSync(join(dir, 'solta'))).toBe(false);
      }, 60_000);
    });

    describe('com uma junção que a própria pessoa pôs no projeto', () => {
      let out: string;
      beforeEach(() => {
        out = mkdtempSync(join(tmpdir(), 'lintel-fora-'));
        for (const name of ['edita.md', 'apaga.md']) writeFileSync(join(out, name), 'de fora');
      });
      afterEach(async () => {
        for (const path of ['ata', 'ata/ext', 'ata/loop']) if (lstatSync(join(dir, path), { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(join(dir, path));
        await rm(out, { recursive: true, force: true });
      });
      const junction = (target: string, path: string) => {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        symlinkSync(target, join(dir, path), 'junction');
      };
      const outside = () => Object.fromEntries(readdirSync(out).sort().map((name) => [name, readFileSync(join(out, name), 'utf8')]));

      it.each(['ata/\n', 'ata/*\n'])('ignorada: o que está atrás dela não vai ao agente, não é gravado nem apagado, e o erro cita: %j', async (patterns) => {
        await ignore(patterns);
        junction(out, 'ata/ext');
        let sent = true;
        scripts.claude = (input) => {
          sent = existsSync(join(input.cwd, 'ata/ext'));
          return [write('ata/ext/edita.md', 'do agente'), write('ata/ext/novo.md', 'do agente'), write('ata/ok.md', 'ok'), done];
        };
        const { record } = await send('faça');
        expect(sent).toBe(false);
        expect(outside()).toEqual({ 'apaga.md': 'de fora', 'edita.md': 'de fora' });
        expect(record.state).toBe('erro');
        for (const text of ['junção', 'ata/ext/edita.md', 'ata/ext/novo.md']) expect(record.error).toContain(text);
        expect(readFileSync(ata('ok.md'), 'utf8')).toBe('ok');
      });

      it('posta durante a execução no lugar de uma pasta: nada é gravado nem apagado atrás dela', async () => {
        await ignore();
        for (const name of ['edita.md', 'apaga.md']) put(`ata/ext/${name}`, 'de fora');
        scripts.claude = (input) => {
          rmSync(ata('ext'), { recursive: true });
          junction(out, 'ata/ext');
          unlinkSync(join(input.cwd, 'ata/ext/apaga.md'));
          return [write('ata/ext/edita.md', 'do agente'), done];
        };
        const { record } = await send('faça');
        expect(outside()).toEqual({ 'apaga.md': 'de fora', 'edita.md': 'de fora' });
        for (const name of ['apaga.md', 'edita.md']) expect(record.error).toContain(`ata/ext/${name}`);
      });

      it.each(['.', 'segredos'])('que volta para dentro do projeto (%s): a execução roda, e nada passa por ela', async (target) => {
        await ignore('ata/\nsegredos/\n');
        put('segredos/s.md', 'meu');
        junction(join(dir, target), 'ata/loop');
        let sent: string[] = [];
        scripts.claude = (input) => {
          sent = readdirSync(input.cwd, { recursive: true }).map(String);
          return [write('ata/ok.md', 'ok'), done];
        };
        expect((await send('faça')).record).toMatchObject({ state: 'pronto', error: null });
        expect(sent.filter((path) => /loop|segredos|s\.md$/.test(path))).toEqual([]);
        expect(readFileSync(ata('ok.md'), 'utf8')).toBe('ok');
      }, 60_000);

      it.each(['ata/\n', 'ata\n', 'ata/*\n'])('no lugar da pasta da etapa, e ignorada: nada é enviado, e o erro diz por quê: %j', async (patterns) => {
        await ignore(patterns);
        junction(out, 'ata');
        let ran = false;
        scripts.claude = () => ((ran = true), [write('ata/edita.md', 'do agente'), done]);
        const { record } = await send('faça');
        expect(ran).toBe(false);
        expect(record.state).toBe('erro');
        for (const text of ['ata', 'junção', '.gitignore', 'Nada foi enviado']) expect(record.error).toContain(text);
        expect(outside()).toEqual({ 'apaga.md': 'de fora', 'edita.md': 'de fora' });
      });

      it.each(['ata', 'ata/ext'])('que o git não ignora (%s): continua sendo seguida, como uma pasta', async (path) => {
        await ignore('nada/\n');
        junction(out, path);
        scripts.claude = (input) => {
          expect(readFileSync(join(input.cwd, path, 'edita.md'), 'utf8')).toBe('de fora');
          unlinkSync(join(input.cwd, path, 'apaga.md'));
          return [write(`${path}/edita.md`, 'do agente'), write(`${path}/novo.md`, 'do agente'), done];
        };
        expect((await send('faça')).record).toMatchObject({ state: 'pronto', error: null });
        expect(outside()).toEqual({ 'edita.md': 'do agente', 'novo.md': 'do agente' });
      });
    });

    it('hard link que o agente criou: não volta, e a execução seguinte não escreve no arquivo de fora', async () => {
      await ignore();
      const out = mkdtempSync(join(tmpdir(), 'lintel-fora-'));
      for (const name of ['novo.md', 'velho.md']) writeFileSync(join(out, name), 'de fora');
      put('ata/velho.md', 'da pessoa');
      scripts.claude = (input) => {
        unlinkSync(join(input.cwd, 'ata/velho.md'));
        for (const name of ['novo.md', 'velho.md']) linkSync(join(out, name), join(input.cwd, 'ata', name));
        return [done];
      };
      const { record } = await send('faça');
      expect(record.state).toBe('erro');
      expect(record.error).toMatch(/ata\/(novo|velho)\.md/);
      expect(existsSync(ata('novo.md'))).toBe(false);
      expect(readFileSync(ata('velho.md'), 'utf8')).toBe('da pessoa');

      put('ata/novo.md', 'da pessoa');
      scripts.claude = () => [done];
      expect((await send('de novo')).record.state).toBe('pronto');
      for (const name of ['novo.md', 'velho.md']) expect(readFileSync(join(out, name), 'utf8')).toBe('de fora');
      await rm(out, { recursive: true });
    });

    it('se o agente troca o `.git` da cópia por um arquivo que aponta para outro repositório, o Lintel não trabalha nele', async () => {
      const other = mkdtempSync(join(tmpdir(), 'lintel-outro-'));
      const repo = new GitRepo(other);
      await repo.init();
      writeFileSync(join(other, 'a.md'), 'v1');
      await repo.commitAll('v1');
      scripts.claude = (input) => {
        rmSync(join(input.cwd, '.git'), { recursive: true, force: true });
        writeFileSync(join(input.cwd, '.git'), `gitdir: ${join(other, '.git')}\n`);
        return [write('ata/a.md', 'do agente'), done];
      };
      expect((await send('faça')).record.state).toBe('erro');
      scripts.claude = () => [write('ata/b.md', 'ok'), done];
      expect((await send('de novo')).record).toMatchObject({ state: 'pronto', error: null });
      expect((await repo.log()).map((c) => c.message)).toEqual(['v1']);
      await rm(other, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });

    it('o hard link da própria pessoa vai, volta e continua ligado', async () => {
      await ignore();
      put('ata/a.md', 'da pessoa');
      const other = join(dir, 'reunioes', 'outro-nome.md');
      linkSync(ata('a.md'), other);
      scripts.claude = (input) => {
        expect(readFileSync(join(input.cwd, 'ata/a.md'), 'utf8')).toBe('da pessoa');
        return [write('ata/a.md', 'do agente'), done];
      };
      expect((await send('faça')).record).toMatchObject({ state: 'pronto', error: null });
      for (const file of [ata('a.md'), other]) expect(readFileSync(file, 'utf8')).toBe('do agente');
    });

    it.runIf(process.platform === 'win32')('arquivo preso por outro programa: o erro cita o arquivo e diz que nada entrou', async () => {
      await ignore();
      for (const name of ['a', 'b']) put(`ata/${name}.md`, 'velho');
      const holder = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${ata('b.md')}','Open','Read','Read');'ok';Start-Sleep 120`]);
      await new Promise((resolve) => holder.stdout.once('data', resolve));
      scripts.claude = () => [...['a', 'b', 'novo'].map((name) => write(`ata/${name}.md`, 'do agente')), done];
      const { record } = await send('faça');
      holder.kill();
      await new Promise((resolve) => holder.once('exit', resolve));
      expect(record.state).toBe('erro');
      for (const text of ['ata/b.md', 'nada do que o agente fez entrou', 'Outro programa está usando']) expect(record.error).toContain(text);
      for (const name of ['a', 'b']) expect(readFileSync(ata(`${name}.md`), 'utf8')).toBe('velho');
      expect(existsSync(ata('novo.md'))).toBe(false);
    }, 60_000);

    it('o que o agente pôs num repositório git que ele mesmo criou também volta, sem o git dele', async () => {
      await ignore();
      scripts.claude = (input) => {
        mkdirSync(join(input.cwd, 'ata/sub/.git/objects'), { recursive: true });
        writeFileSync(join(input.cwd, 'ata/sub/.git/HEAD'), 'ref: refs/heads/main\n');
        mkdirSync(join(input.cwd, 'ata/sub/.git/refs'));
        return [write('ata/sub/a.md', 'do agente'), done];
      };
      expect((await send('faça')).record).toMatchObject({ state: 'pronto', error: null });
      expect(readdirSync(ata('sub'))).toEqual(['a.md']);
    });

    it('o que o agente criou, mudou e apagou volta, sem marcador, e o que ele não tocou fica como está', async () => {
      await ignore();
      put('ata/muda.md', 'Ana Souza\r\nvelha\r\n');
      put('ata/apaga.md', 'x');
      put('ata/fica.json', '{"a":1}');
      let sight: Promise<string> | null = null;
      scripts.claude = (input) => {
        sight = seen(input);
        expect(readFileSync(join(input.cwd, 'ata/muda.md'), 'utf8')).toContain('PESSOA_OCULTA_1');
        unlinkSync(join(input.cwd, 'ata/apaga.md'));
        return [write('ata/muda.md', 'PESSOA_OCULTA_1 nova\n'), write('ata/PESSOA_OCULTA_1.md', 'CPF_OCULTO_1'), done];
      };
      const { record } = await send('faça');

      expect(record).toMatchObject({ state: 'pronto', error: null });
      for (const secret of SECRETS) expect((await sight!).toLowerCase()).not.toContain(secret.toLowerCase());
      expect(readFileSync(ata('muda.md'), 'utf8')).toBe('Ana Souza nova\n');
      expect(readFileSync(ata('fica.json'), 'utf8')).toBe('{"a":1}');
      const names = readdirSync(join(dir, 'ata'));
      expect(names).toHaveLength(3);
      expect(names.join()).not.toMatch(/OCULT|apaga/);
      expect(readFileSync(ata(names.find((n) => /^ana/i.test(n))!), 'utf8')).toBe('529.982.247-25');
      expect(await new GitRepo(dir).listFiles(['ata'])).toEqual([]);
    });

    it('a segunda execução parte do que está no projeto, e não do que sobrou na cópia', async () => {
      await ignore();
      scripts.claude = () => [write('ata/a.md', 'um'), write('ata/b.md', 'um'), done];
      await send('faça');
      put('ata/a.md', 'editado pela pessoa');
      await rm(ata('b.md'));
      scripts.claude = (input) => {
        expect(readFileSync(join(input.cwd, 'ata/a.md'), 'utf8')).toBe('editado pela pessoa');
        expect(existsSync(join(input.cwd, 'ata/b.md'))).toBe(false);
        return [write('ata/c.md', 'dois'), done];
      };
      expect((await send('de novo')).record.state).toBe('pronto');
      expect(readFileSync(ata('a.md'), 'utf8')).toBe('editado pela pessoa');
      expect(readdirSync(join(dir, 'ata')).sort()).toEqual(['a.md', 'c.md']);
    });

    it('o que a pessoa mudou ou criou durante a execução não se perde: o erro cita, e o resto volta', async () => {
      await ignore();
      put('ata/editado.md', 'velho');
      put('ata/apagado.md', 'velho');
      scripts.claude = (input) => {
        unlinkSync(join(input.cwd, 'ata/apagado.md'));
        for (const name of ['editado', 'apagado', 'criado']) put(`ata/${name}.md`, 'da pessoa');
        return [...['editado', 'criado', 'outro'].map((name) => write(`ata/${name}.md`, 'do agente')), done];
      };
      const { record } = await send('faça');

      expect(record.state).toBe('erro');
      for (const name of ['editado', 'apagado', 'criado']) {
        expect(readFileSync(ata(`${name}.md`), 'utf8')).toBe('da pessoa');
        expect(record.error).toContain(`ata/${name}.md`);
      }
      expect(record.error).not.toContain('outro.md');
      expect(readFileSync(ata('outro.md'), 'utf8')).toBe('do agente');
    });

    it('o ignorado que não é documento não vai ao agente nem volta, e um aviso cita o que ficou de fora', async () => {
      await ignore('ata/\nsegredos/\n');
      put('ata/.env', 'CHAVE=original');
      put('segredos/a.md', 'meu');
      scripts.claude = (input) => {
        expect(existsSync(join(input.cwd, 'ata/.env')) || existsSync(join(input.cwd, 'segredos'))).toBe(false);
        return [write('ata/.env', 'CHAVE=outra'), write('ata/node_modules/x/index.js'), write('segredos/a.md', 'do agente'), write('ata/ok.md', 'ok'), done];
      };
      const { record } = await send('faça');
      expect(record).toMatchObject({ state: 'pronto', error: null });
      expect(notices()).toContain('ata/node_modules/x/index.js');
      expect(readFileSync(ata('.env'), 'utf8')).toBe('CHAVE=original');
      expect(readFileSync(join(dir, 'segredos/a.md'), 'utf8')).toBe('meu');
      expect(existsSync(ata('node_modules'))).toBe(false);
      expect(readFileSync(ata('ok.md'), 'utf8')).toBe('ok');
    });

    it('o documento já versionado que passou a ser ignorado também volta, e a edição da pessoa vira versão', async () => {
      put('ata/a.md', 'v1');
      put('ata/b.md', 'v1');
      await ignore();
      await new GitRepo(dir).commitAll('base');
      const git = simpleGit(dir);
      await git.raw(['add', '-f', 'ata']);
      await git.commit('versiona');
      scripts.claude = (input) => {
        unlinkSync(join(input.cwd, 'ata/b.md'));
        put('ata/a.md', 'da pessoa');
        return [write('ata/a.md', 'do agente'), done];
      };
      const { record } = await send('faça');
      // O git versiona o arquivo, mas recusa o `add` dele: quem salva à mão vê a mesma mensagem.
      expect(record.state).toBe('erro');
      expect(record.error).toContain('manda o git ignorar o que você mudou');
      expect(record.error).not.toContain('ata/');
      expect(readFileSync(ata('a.md'), 'utf8')).toBe('do agente');
      expect(existsSync(ata('b.md'))).toBe(false);
      expect(await git.raw(['log', '-p', '--', 'ata/a.md'])).toContain('+da pessoa');
    });

    it('ignorado só nesta máquina (`info/exclude`): nem uma edição pequena ou um nome com outra caixa se perde', async () => {
      await new GitWorkspace({ check: async () => undefined }).ignoreLocally(dir, ['ata/']);
      put('ata/[a] é.md', 'CPF 529.982.247-25');
      put('ata/b.json', '{"n":1}');
      put('ata/c.json', '{"n":1}');
      scripts.claude = (input) => {
        expect(readFileSync(join(input.cwd, 'ata/[a] é.md'), 'utf8')).toBe('CPF CPF_OCULTO_1');
        put('ata/[a] é.md', 'CPF 52998224725');
        put('ata/b.json', '{"n":2}');
        put('ata/Novo.md', 'da pessoa');
        return [...['[a] é.md', 'b.json', 'c.json', 'novo.md'].map((name) => write(`ata/${name}`, '{"n":3}')), done];
      };
      const { record } = await send('faça');
      for (const name of ['[a] é.md', 'b.json', 'novo.md']) expect(record.error).toContain(`ata/${name}`);
      expect(['[a] é.md', 'b.json', 'Novo.md', 'c.json'].map((name) => readFileSync(ata(name), 'utf8'))).toEqual(['CPF 52998224725', '{"n":2}', 'da pessoa', '{"n":3}']);
    });

    it('o que uma execução cancelada criou não aparece na seguinte', async () => {
      await ignore();
      scripts.claude = () => [write('ata/meio.md'), { type: 'erro', message: 'caiu' }];
      await send('faça');
      scripts.claude = () => [done];
      expect((await send('de novo')).record.state).toBe('pronto');
      expect(existsSync(ata('meio.md'))).toBe(false);
    });

    it('pausar e retomar traz o que foi feito antes da pausa e não apaga a edição feita nela', async () => {
      await ignore();
      put('ata/a.md', 'velho da Ana Souza');
      scripts.claude = () => [write('ata/a.md', 'do agente'), write('ata/b.md', 'PESSOA_OCULTA_1'), { type: 'esperar-cancelar' }];
      sendMessage(deps, { projectId: 'p1', stage: 'ata', text: 'faça', provider: 'claude', skill: 'eco' });
      const first = context();
      const running = runAgent(deps, queued.at(-1)!, first.ctx);
      await vi.waitFor(() => expect(existsSync(join(agents.claude.runs[0]!.cwd, 'ata/b.md'))).toBe(true), 10_000);
      first.controller.abort('pausar');
      await running;
      put('ata/a.md', 'editado na pausa');
      scripts.claude = () => [done];
      await runAgent(deps, queued.at(-1)!, context(first.saved.at(-1)!).ctx);
      expect(deps.chat.getRun(queued.at(-1)!)?.error).toContain('ata/a.md');
      expect(readFileSync(ata('a.md'), 'utf8')).toBe('editado na pausa');
      expect(readFileSync(ata('b.md'), 'utf8')).toBe('Ana Souza');
    });
  });
});
