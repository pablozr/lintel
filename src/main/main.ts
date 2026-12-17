import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { registerIpc } from './app/container';
import { registerRendererScheme, serveRenderer } from './app/renderer-protocol';
import { runSmokeCheck } from './app/smoke';
import { startAutoUpdate } from './app/updater';
import { createMainWindow } from './app/window';

const devServerUrl = app.isPackaged ? undefined : process.env['LINTEL_DEV_URL'];

registerRendererScheme();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });

  void app.whenReady().then(() => {
    serveRenderer(join(__dirname, '../renderer/browser'));
    registerIpc();
    const win = createMainWindow(devServerUrl);
    if (process.env['LINTEL_SMOKE'] === '1') runSmokeCheck(win);
    else startAutoUpdate();
  });

  app.on('window-all-closed', () => app.quit());
}
