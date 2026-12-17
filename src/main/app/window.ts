import { BrowserWindow, desktopCapturer, shell } from 'electron';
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

  // O áudio do sistema da gravação (fase 3a): `getDisplayMedia` no renderer vira o loopback do
  // Windows, a cópia do que vai para o alto-falante. A tela vem junto e o renderer descarta o vídeo.
  win.webContents.session.setDisplayMediaRequestHandler((_request, callback) => {
    void desktopCapturer
      .getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then(([screen]) => callback(screen ? { video: screen, audio: 'loopback' } : {}))
      .catch(() => callback({}));
  });

  win.once('ready-to-show', () => win.show());
  void win.loadURL(devServerUrl ?? `${rendererOrigin}/`);
  return win;
}
