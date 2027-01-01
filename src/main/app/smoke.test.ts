import { EventEmitter } from 'node:events';
import type { BrowserWindow } from 'electron';
import { afterEach, expect, it, vi } from 'vitest';
import type { Services } from './container';
import { runSmokeCheck } from './smoke';

const electron = vi.hoisted(() => ({ app: { on: vi.fn(), exit: vi.fn(), getVersion: () => '1.0.0', getPath: () => '' } }));
vi.mock('electron', () => electron);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** O passo `reconstruir`, o mais curto, com a tela falsa: responde à sonda de isolamento e à lista da sidebar. */
async function run(consoleMessage?: string) {
  vi.stubEnv('LINTEL_SMOKE_STEP', 'reconstruir');
  vi.stubEnv('LINTEL_SMOKE_SCREENSHOT', '');
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const printed = vi.spyOn(console, 'log').mockImplementation(() => {});
  electron.app.exit.mockReset();
  const answers: unknown[] = [
    { require: 'undefined', process: 'undefined', windowRequire: 'undefined', api: 'object', version: '1.0.0' },
    ['Projeto do smoke'],
  ];
  const contents = Object.assign(new EventEmitter(), { executeJavaScript: async () => answers.shift() });
  runSmokeCheck({ webContents: contents, setIgnoreMouseEvents: () => {} } as unknown as BrowserWindow, {} as Services);
  if (consoleMessage) contents.emit('console-message', { level: 'error', message: consoleMessage, sourceId: 'app://renderer/main.js', lineNumber: 1 });
  contents.emit('did-finish-load');
  await vi.waitFor(() => expect(electron.app.exit).toHaveBeenCalled(), { timeout: 2000 });
  const report = JSON.parse(String(printed.mock.calls.at(-1)?.[0]).replace('LINTEL_SMOKE ', '')) as Record<string, unknown>;
  return { code: electron.app.exit.mock.calls[0]?.[0], report };
}

it('sem erro no console, o passo passa', async () => {
  const { code, report } = await run();

  expect(report).toMatchObject({ ok: true, checks: { consoleSemErro: true } });
  expect(code).toBe(0);
});

it('um erro no console reprova o passo e vai para o relatório', async () => {
  const { code, report } = await run('ERROR Error: quebrou');

  expect(report).toMatchObject({ ok: false, checks: { consoleSemErro: false }, console: ['ERROR Error: quebrou (app://renderer/main.js:1)'] });
  expect(code).toBe(1);
});
