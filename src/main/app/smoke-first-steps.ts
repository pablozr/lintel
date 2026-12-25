import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { EXAMPLE_PROJECT } from '../../shared/contracts';
import { FakeTranscriber } from '../modules/meetings';
import { GitRepo } from '../platform/git';
import type { Services } from './container';

/** Uma máquina limpa: os dois modelos faltam (0,9 GB) e o download demora o bastante para a tela mostrar o progresso. */
export const emptyMachineTranscriber = () => new FakeTranscriber({ downloadSteps: 10, stepMs: 200, missingBytes: 445_500_000 });

/** O login de cada IA como o teste quer, sem depender do que esta máquina tem instalado. Devolve quem desfaz. */
export function fakeLogins(services: Services): { claude: { installed: boolean; loggedIn: boolean }; restore(): void } {
  const { agents } = services.workflow;
  const real = { ...agents };
  const claude = { installed: false, loggedIn: false };
  const login = (state: { installed: boolean; loggedIn: boolean }) => async () => ({ ...state, mode: null, detail: '' });
  agents.claude = Object.assign(Object.create(real.claude) as typeof real.claude, { checkLogin: () => login(claude)() });
  for (const id of ['codex', 'opencode'] as const)
    agents[id] = Object.assign(Object.create(real[id]) as (typeof real)[typeof id], { checkLogin: login({ installed: false, loggedIn: false }) });
  return { claude, restore: () => void Object.assign(agents, real) };
}

/** Do app vazio à etapa da ata: conecta a IA, baixa os modelos e abre o exemplo. Com `ask`, gera a ata de verdade. */
export async function firstStepsThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  services: Services,
  logins: ReturnType<typeof fakeLogins>,
  ask: ((text: string) => Promise<{ errors: string[]; timedOut: boolean }>) | null,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    if (!shots) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
    writeFileSync(join(shots, `primeiros-passos-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const click = (selector: string) => js(`(${waitForInRenderer})('${selector}').then((el) => { el.click(); return true; })`);
  const has = (selector: string) => js<boolean>(`(${waitForInRenderer})('${selector}', 10000).then(() => true, () => false)`);
  const commands = () => js<string[]>(`[...document.querySelectorAll('[data-testid="step-ai"] code')].map((e) => e.textContent)`);
  const home = () => js(`(() => { document.querySelector('[data-testid="go-home"]').click(); })()`);

  win.setContentSize(1280, 800);
  checks['mostraOsPassos'] = (await has('[data-testid="step-ai"][data-state="falta"]')) && (await has('[data-testid="step-models"][data-state="faltam"]'));
  report['semIA'] = await commands();
  checks['ensinaAInstalar'] = (await commands()).some((c) => c.includes('Anthropic.ClaudeCode'));
  await shot('vazio');
  nativeTheme.themeSource = 'light';
  await shot('claro');
  nativeTheme.themeSource = 'dark';
  win.setContentSize(1100, 700);
  checks['semRolagemX'] = await js<boolean>(`document.documentElement.scrollWidth <= innerWidth && (() => { const el = document.querySelector('.abaixo'); return el.scrollWidth <= el.clientWidth; })()`);
  await shot('minimo');
  win.setContentSize(1280, 800);

  // Sem tocar na área de transferência de quem está usando o PC.
  report['copiou'] = await js<string>(`(async () => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { copied = text; } } });
    document.querySelector('[data-testid="copy-command"]').click();
    await new Promise((r) => setTimeout(r, 50));
    return isSecureContext ? copied : 'contexto inseguro';
  })()`);
  checks['copiaOComando'] = report['copiou'] === (await commands())[0];

  // A pessoa instala e entra pelo terminal; a janela ganha foco de novo e o Lintel percebe sozinho.
  logins.claude.installed = true;
  await js(`window.dispatchEvent(new Event('focus'))`);
  checks['pedeSoOLogin'] = await js<boolean>(`(async () => {
    for (let i = 0; i < 100; i++) {
      if (document.querySelectorAll('[data-testid="step-ai"] code').length === 1) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  })()`);
  logins.claude.loggedIn = true;
  await js(`window.dispatchEvent(new Event('focus'))`);
  checks['percebeOLogin'] = await has('[data-testid="step-ai"][data-state="feito"]');

  await click('[data-testid="step-models-download"]');
  checks['mostraOProgresso'] = await has('[data-testid="step-models"][data-state="baixando"]');
  await shot('baixando');
  checks['baixouOsModelos'] = await has('[data-testid="step-models"][data-state="prontos"]');

  await click('[data-testid="step-example-open"]');
  checks['abreNaAta'] = await has('[data-testid="chat-send"]');
  const project = services.projects.index.list().find((p) => p.name === EXAMPLE_PROJECT);
  if (!project) throw new Error('projeto de exemplo não criado');
  report['gitLog'] = (await new GitRepo(project.dir).log()).map((c) => c.message);
  await shot('ata');

  if (ask) {
    logins.restore();
    const answer = await ask('Gere a ata da última reunião.');
    const file = join(project.dir, 'ata', '2026-12-10-1000.md');
    report['errosDoAgente'] = answer.errors;
    checks['gerouAAta'] = !answer.timedOut && answer.errors.length === 0 && existsSync(file);
    if (existsSync(file)) report['ata'] = readFileSync(file, 'utf8');
    await shot('ata-pronta');
  }

  await home();
  checks['somemNoFim'] = (await has('[data-testid="home-projects"]')) && !(await js<boolean>(`!!document.querySelector('[data-testid="first-steps"]')`));
  await shot('fim');
}
