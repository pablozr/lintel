import { app, type BrowserWindow } from 'electron';

/**
 * Com LINTEL_SMOKE=1, confere o isolamento do renderer e o canal app:version,
 * imprime o resultado em JSON e fecha. Usado por `npm run smoke` e pelo CI.
 */
export function runSmokeCheck(win: BrowserWindow): void {
  win.webContents.once('did-finish-load', async () => {
    const result = await win.webContents.executeJavaScript(`
      new Promise((resolve) => {
        const started = Date.now();
        const poll = () => {
          const version = document.querySelector('[data-testid="app-version"]')?.textContent?.trim();
          if (version || Date.now() - started > 10000) {
            resolve({
              require: typeof require,
              process: typeof process,
              windowRequire: typeof window.require,
              api: typeof window.api,
              version: version ?? null,
            });
          } else setTimeout(poll, 100);
        };
        poll();
      })
    `);
    const ok =
      result.require === 'undefined' &&
      result.process === 'undefined' &&
      result.windowRequire === 'undefined' &&
      result.api === 'object' &&
      result.version === app.getVersion();
    console.log(`LINTEL_SMOKE ${JSON.stringify({ ok, expectedVersion: app.getVersion(), ...result })}`);
    app.exit(ok ? 0 : 1);
  });
}
