import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';
import { COUNT_JOB } from '../platform/jobs';
import type { Services, ServicesOptions } from './container';

/** Passos do job falso que rodaram nesta abertura do app. */
const countSteps: number[] = [];
export const smokeOptions: ServicesOptions = { onCountStep: (step) => countSteps.push(step) };

const SMOKE_PROJECT = 'Projeto do smoke';

type Step = 'criar' | 'reabrir' | 'reconstruir';

/**
 * Com LINTEL_SMOKE=1, confere o isolamento do renderer e roda um passo de LINTEL_SMOKE_STEP:
 * - criar: cria um projeto pela tela, confere o git log e derruba o app com o job falso no meio;
 * - reabrir: a lista continua lá e o job retoma do checkpoint;
 * - reconstruir: com o .sqlite apagado, a lista volta a partir das pastas.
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
      await win.webContents
        .capturePage()
        .then((image) => writeFileSync(join(shots, `${step}.png`), image.toPNG()))
        .catch((error: unknown) => console.error('smoke: sem captura de tela', error));
    const ok = Object.values(checks).every(Boolean);
    console.log(`LINTEL_SMOKE ${JSON.stringify({ ok, checks, ...report })}`);
    app.exit(ok ? 0 : 1);
  });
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

const sidebarProjects = `async () => {
  const waitFor = ${waitForInRenderer};
  await waitFor('app-sidebar .projeto');
  return [...document.querySelectorAll('app-sidebar .projeto')].map((el) => el.textContent.trim());
}`;
