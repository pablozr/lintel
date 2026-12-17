import { BrowserWindow, shell } from 'electron';
import { join } from 'node:path';
import { rendererOrigin } from './renderer-protocol';

export function createMainWindow(devServerUrl: string | undefined): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0E0F10',
    title: 'Lintel',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const allowedOrigin = devServerUrl ? new URL(devServerUrl).origin : rendererOrigin;

  // Nada de navegar para fora do app nem abrir janelas novas: links externos vão para o navegador.
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== allowedOrigin) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.once('ready-to-show', () => win.show());
  void win.loadURL(devServerUrl ?? `${rendererOrigin}/`);
  return win;
}
