import { chatThroughUi } from './smoke-chat';
import { smokeUi } from './smoke-ui';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';

const KEYS = {
  Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
  k: { code: 'KeyK', windowsVirtualKeyCode: 75 },
  '\\': { code: 'Backslash', windowsVirtualKeyCode: 220 },
};

/** Só com o teclado: o foco fica na barra quando ela muda, e os atalhos não agem por trás de uma confirmação. */
export async function focusThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has } = smokeUi(win, js, waitForInRenderer);
  const devtools = win.webContents.debugger;
  devtools.attach('1.3');
  // A janela do smoke pode estar atrás de outra: a página age como se tivesse o foco.
  await devtools.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const press = async (key: keyof typeof KEYS, ctrl = false) => {
    const event = { key, ...KEYS[key], modifiers: ctrl ? 2 : 0, ...(ctrl ? { text: undefined } : {}) };
    await devtools.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
    await devtools.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...event, text: undefined });
    await new Promise((resolve) => setTimeout(resolve, 400));
  };
  const focus = (selector: string) => js(`document.querySelector(${JSON.stringify(selector)}).focus(); true`);
  const focused = () => js<string>(`(() => {
    const el = document.activeElement;
    return el?.dataset.testid ?? (el?.matches('app-sidebar .projeto') ? 'projeto' : el?.tagName ?? '');
  })()`);
  const present = (selector: string) => js<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`);
  const width = () => js<number>(`document.querySelector('app-sidebar').getBoundingClientRect().width`);

  win.setContentSize(1600, 900);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await focus('[data-testid="toggle-sidebar"]');
  await press('Enter');
  report['aoRecolher'] = await focused();
  checks['recolherMantemOFoco'] = report['aoRecolher'] === 'toggle-sidebar' && (await width()) < 60;
  await shot('foco-recolhida');
  await press('Enter');
  report['aoAbrir'] = await focused();
  checks['abrirMantemOFoco'] = report['aoAbrir'] === 'toggle-sidebar' && (await width()) > 200;

  // A ata muda depois de aprovada: o projeto vai para "Esperando você" quando o Enter o relê.
  const group = () => js<string>(`document.querySelector('app-sidebar [role="group"]').getAttribute('aria-label')`);
  const before = await group();
  const saveMinutes = async (text: string) => {
    writeFileSync(join(project.dir, 'ata', 'ata.md'), `# Ata\n\n${text}`);
    await new GitRepo(project.dir).commitAll('ata: exemplo');
  };
  await saveMinutes('Decidimos o portal.');
  await js(`window.api.projects.approve(${JSON.stringify(project.id)}, 'ata', 'Marina').then(() => true)`);
  await saveMinutes('Decidimos o portal e o app.');
  await focus('app-sidebar .projeto');
  await press('Enter');
  for (let i = 0; i < 100 && (await group()) === before; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  report['grupos'] = [before, await group()];
  report['aoMudarDeGrupo'] = await focused();
  checks['mudouDeGrupo'] = before === 'Projetos' && (await group()) === 'Esperando você';
  checks['grupoMantemOFoco'] = report['aoMudarDeGrupo'] === 'projeto';
  await shot('foco-grupo');

  const conversation = () => js<string | null>(`document.querySelector('[data-testid="toggle-conversation"]').getAttribute('aria-pressed')`);
  const shown = await conversation();
  await click('[aria-label="Mais ações"]');
  await click('[data-testid="archive-project"]');
  checks['perguntaCitaOProjeto'] = await js<boolean>(`document.querySelector('[data-testid="confirm-dialog"][open]')?.innerText.includes('Projeto do smoke') ?? false`);
  await press('k', true);
  checks['paletaNaoAbrePorTras'] = !(await present('[data-testid="palette"]')) && (await present('[data-testid="confirm-dialog"][open]'));
  await press('\\', true);
  checks['atalhoNaoAgePorTras'] = (await conversation()) === shown;
  await press('Escape');
  checks['escCancela'] = !(await present('[data-testid="confirm-dialog"][open]')) && (await present('.trilho .passo'));
  await press('k', true);
  checks['atalhoVoltaDepois'] = await has('[data-testid="palette"]');
  await press('Escape');
  await chatThroughUi(win, js, waitForInRenderer, press, report, checks);
  devtools.detach();
}
