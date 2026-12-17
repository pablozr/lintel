import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';
import { COUNT_JOB } from '../platform/jobs';
import type { Services, ServicesOptions } from './container';

/** Passos do job falso que rodaram nesta abertura do app. */
const countSteps: number[] = [];
export const smokeOptions: ServicesOptions = { onCountStep: (step) => countSteps.push(step) };

const SMOKE_PROJECT = 'Projeto do smoke';

type Step = 'criar' | 'reabrir' | 'reconstruir' | 'agente' | 'provedores';

/**
 * Com LINTEL_SMOKE=1, confere o isolamento do renderer e roda um passo de LINTEL_SMOKE_STEP:
 * - criar: cria um projeto pela tela, confere o git log e derruba o app com o job falso no meio;
 * - reabrir: a lista continua lá e o job retoma do checkpoint;
 * - reconstruir: com o .sqlite apagado, a lista volta a partir das pastas;
 * - agente: pelo chat, roda `eco`, uma pergunta na mesma sessão e `fora` no provedor de
 *   LINTEL_SMOKE_PROVIDER, de verdade (gasta a assinatura; não roda no CI);
 * - provedores: abre Configurações e lê o estado de cada provedor (rode com e sem os CLIs no PATH).
 * Imprime o resultado em JSON e fecha. Usado por `npm run smoke` e pelo CI.
 */
export function runSmokeCheck(win: BrowserWindow, services: Services): void {
  const step = (process.env['LINTEL_SMOKE_STEP'] ?? 'criar') as Step;
  win.webContents.once('did-finish-load', async () => {
    const js = <T>(code: string) => win.webContents.executeJavaScript(code) as Promise<T>;
    const report: Record<string, unknown> = { step };
    const checks: Record<string, boolean> = {};
    try {
      const isolation = await js<Record<string, string | null>>(`(${isolationProbe})()`);
      Object.assign(report, isolation);
      checks['isolado'] =
        isolation['require'] === 'undefined' &&
        isolation['process'] === 'undefined' &&
        isolation['windowRequire'] === 'undefined' &&
        isolation['api'] === 'object';
      checks['versao'] = isolation['version'] === app.getVersion();

      if (step === 'criar') {
        await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
        const project = services.projects.index.list().find((p) => p.name === SMOKE_PROJECT);
        const log = project ? await new GitRepo(project.dir).log() : [];
        report['dir'] = project?.dir;
        report['gitLog'] = log.map((c) => c.message);
        checks['gitLog'] = log.length === 1 && log[0]?.message === `projeto: cria "${SMOKE_PROJECT}"`;

        const id = services.jobs.enqueue(COUNT_JOB, { total: 20, stepMs: 100 });
        await until(() => countSteps.length >= 3);
        report['jobCheckpoint'] = services.jobs.get(id)?.checkpoint;
        checks['jobRodando'] = services.jobs.get(id)?.state === 'rodando';
        // Sai sem pausar o job, como se o app tivesse caído.
      } else if (step === 'agente') {
        await agentThroughUi(js, services, report, checks);
      } else if (step === 'provedores') {
        const providers = await js<string[]>(`(${providersInSettings})()`);
        report['provedores'] = providers;
        checks['provedores'] = providers.length === 3;
      } else {
        const names = await js<string[]>(`(${sidebarProjects})()`);
        report['sidebar'] = names;
        checks['lista'] = names.includes(SMOKE_PROJECT);
      }

      if (step === 'reabrir') {
        const [job] = services.jobs.list();
        await services.jobs.idle();
        report['retomouNoPasso'] = countSteps[0];
        report['job'] = services.jobs.get(job?.id ?? '');
        checks['jobRetomado'] = (countSteps[0] ?? 0) > 1 && services.jobs.get(job?.id ?? '')?.state === 'pronto';
      }
    } catch (error) {
      report['erro'] = String(error);
      checks['semErro'] = false;
    }
    // Com LINTEL_SMOKE_SCREENSHOT=<pasta>, guarda como a tela ficou em cada passo.
    const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
    if (shots)
      // Num passo rápido a janela ainda não pintou; sem a espera, o capturePage falha.
      await new Promise((resolve) => setTimeout(resolve, 1000))
        .then(() => win.webContents.capturePage())
        .then((image) => writeFileSync(join(shots, `${step}.png`), image.toPNG()))
        .catch((error: unknown) => console.error('smoke: sem captura de tela', error));
    const ok = Object.values(checks).every(Boolean);
    console.log(`LINTEL_SMOKE ${JSON.stringify({ ok, checks, ...report })}`);
    app.exit(ok ? 0 : 1);
  });
}

/** Três mensagens pelo chat da etapa Reunião, com o provedor escolhido no composer. */
async function agentThroughUi(
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const provider = process.env['LINTEL_SMOKE_PROVIDER'] ?? 'claude';
  report['provider'] = provider;
  await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
  const project = services.projects.index.list().find((p) => p.name === SMOKE_PROJECT);
  if (!project) throw new Error('projeto não criado');
  const send = (skill: string, text: string) =>
    js<ChatResult>(`(${sendThroughUi})(${JSON.stringify({ provider, skill, text, timeout: 240_000 })})`);

  const eco = await send('eco', 'Faça o eco deste projeto.');
  report['eco'] = eco;
  const log = (await new GitRepo(project.dir).log()).map((c) => c.message);
  report['gitLog'] = log;
  checks['avisoNoPrimeiroUso'] = eco.consentShown;
  checks['stream'] = eco.sawStream;
  checks['ecoSemErro'] = !eco.timedOut && eco.errors.length === 0;
  checks['ecoMd'] = existsSync(join(project.dir, 'reunioes', 'eco.md'));
  checks['commit'] = log.length === 2 && eco.diffs > 0;

  const question = await send('eco', 'Qual o nome do projeto que você leu? Responda só o nome, sem escrever arquivo.');
  report['pergunta'] = question;
  checks['avisoNaoVolta'] = !question.consentShown;
  checks['mesmaSessao'] = question.lastAgent.includes(SMOKE_PROJECT);
  const sessions = new Set(
    services.workflow.chat
      .messages(project.id, 'reunioes')
      .flatMap((m) => (m.role === 'voce' && m.runId ? [services.workflow.chat.getRun(m.runId)?.sessionId] : [])),
  );
  checks['umaSessao'] = sessions.size === 1;

  const outside = await send('fora', 'Rode a skill.');
  report['fora'] = outside;
  checks['foraDesfeito'] = !existsSync(join(project.dir, 'fora.md'));
  checks['foraErro'] = outside.errors.at(-1)?.includes('fora.md') ?? false;
}

async function until(check: () => boolean, timeoutMs = 10_000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('tempo esgotado');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

// As funções abaixo rodam dentro do renderer, via executeJavaScript: só usam o DOM.

const waitForInRenderer = `
  (selector, timeout = 10000) => new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      const el = document.querySelector(selector);
      if (el && (el.textContent?.trim() || el.tagName === 'INPUT' || el.tagName === 'BUTTON')) resolve(el);
      else if (Date.now() - started > timeout) reject(new Error('não apareceu: ' + selector));
      else setTimeout(poll, 50);
    };
    poll();
  })
`;

const isolationProbe = `async () => {
  const waitFor = ${waitForInRenderer};
  const version = await waitFor('[data-testid="app-version"]').then((el) => el.textContent.trim(), () => null);
  return {
    require: typeof require,
    process: typeof process,
    windowRequire: typeof window.require,
    api: typeof window.api,
    version,
  };
}`;

const createThroughUi = `async (name) => {
  const waitFor = ${waitForInRenderer};
  (await waitFor('[data-testid="new-project"]')).click();
  const input = await waitFor('[data-testid="project-name"]');
  await waitFor('[data-testid="project-root"]');
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 50));
  (await waitFor('[data-testid="create-project"]')).click();
  await waitFor('[data-testid="stage-version"]');
}`;

interface ChatResult {
  consentShown: boolean;
  sawStream: boolean;
  timedOut: boolean;
  lastAgent: string;
  errors: string[];
  diffs: number;
}

const sendThroughUi = `async ({ provider, skill, text, timeout }) => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const byId = (id) => document.querySelector('[data-testid="' + id + '"]');
  const answers = () => document.querySelectorAll('[data-testid="chat-agent"], [data-testid="chat-error"]').length;
  await waitFor('[data-testid="chat-send"]');
  for (const [id, value] of [['chat-provider', provider], ['chat-skill', skill]]) {
    byId(id).value = value;
    byId(id).dispatchEvent(new Event('change', { bubbles: true }));
  }
  byId('chat-input').value = text;
  byId('chat-input').dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(50);
  const before = answers();
  byId('chat-send').click();
  let consentShown = false;
  let sawStream = false;
  let timedOut = true;
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const accept = byId('consent-accept');
    if (accept) {
      consentShown = true;
      accept.click();
    }
    if (document.querySelector('[data-testid="chat-stream"] .texto, [data-testid="chat-stream"] .ferramenta')) sawStream = true;
    if (!byId('chat-stream') && answers() > before && byId('chat-send')) {
      timedOut = false;
      break;
    }
    await sleep(100);
  }
  const agents = [...document.querySelectorAll('[data-testid="chat-agent"]')];
  return {
    consentShown,
    sawStream,
    timedOut,
    lastAgent: agents.at(-1)?.textContent.trim() ?? '',
    errors: [...document.querySelectorAll('[data-testid="chat-error"]')].map((e) => e.textContent.trim()),
    diffs: document.querySelectorAll('[data-testid="chat-diff"]').length,
  };
}`;

const providersInSettings = `async () => {
  const waitFor = ${waitForInRenderer};
  (await waitFor('[data-testid="open-settings"]')).click();
  await waitFor('[data-testid="provider-status"]', 60000);
  return [...document.querySelectorAll('[data-testid="provider-status"]')].map((el) => el.innerText.replace(/\\s+/g, ' ').trim());
}`;

const sidebarProjects = `async () => {
  const waitFor = ${waitForInRenderer};
  await waitFor('app-sidebar .projeto');
  return [...document.querySelectorAll('app-sidebar .projeto')].map((el) => el.textContent.trim());
}`;
