import { BrowserWindow, desktopCapturer, nativeTheme, shell } from 'electron';
import { join } from 'node:path';
import type { ThemeChoice } from '../../shared/contracts';
import { appWindows } from '../platform/ipc';
import { rendererOrigin } from './renderer-protocol';

/** Altura da barra de título do DESIGN.md. Os controles do Windows ficam nela, à direita. */
const TITLE_BAR_HEIGHT = 44;

/**
 * Os controles do Windows, com o texto `text-muted` do tema (DESIGN.md). O fundo é transparente: a barra
 * do renderer, com o grão, continua por baixo; uma cor chapada aqui vira um retângulo que destoa dela.
 */
function titleBarOverlay(): Electron.TitleBarOverlayOptions {
  return {
    color: '#00000000',
    symbolColor: nativeTheme.shouldUseDarkColors ? '#a6a49d' : '#57534c',
    height: TITLE_BAR_HEIGHT,
  };
}

/** Põe o tema escolhido em Aparência. O CSS (prefers-color-scheme) e os controles da janela seguem o nativeTheme. */
export function applyTheme(theme: ThemeChoice): void {
  nativeTheme.themeSource = theme === 'claro' ? 'light' : theme === 'escuro' ? 'dark' : 'system';
}

let mainWindow: BrowserWindow | null = null;

/** Traz a janela principal para a frente. Nunca `getAllWindows()[0]`: pode ser a mini. */
export function showMainWindow(): void {
  if (mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.focus();
}

export function secureWebPreferences(preload = 'preload.js'): Electron.WebPreferences {
  return { preload: join(__dirname, '../preload', preload), contextIsolation: true, nodeIntegration: false, sandbox: true };
}

export function rendererUrl(devServerUrl: string | undefined): string {
  return devServerUrl ?? `${rendererOrigin}/`;
}

/** Nada de navegar para fora do app nem abrir janelas novas: links externos vão para o navegador. */
export function lockNavigation(win: BrowserWindow, devServerUrl: string | undefined): void {
  const allowedOrigin = devServerUrl ? new URL(devServerUrl).origin : rendererOrigin;
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== allowedOrigin) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
}

export function createMainWindow(devServerUrl: string | undefined): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d0e0f' : '#ebe9e2',
    title: 'Lintel',
    icon: join(__dirname, devServerUrl ? '../../src/renderer/public' : '../renderer/browser', 'favicon.ico'),
    // Sem moldura: a barra de título é do renderer, dividida pelas colunas (DESIGN.md → Layout).
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBarOverlay(),
    show: false,
    webPreferences: secureWebPreferences(),
  });
  mainWindow = win;
  appWindows.add(win.webContents);
  lockNavigation(win, devServerUrl);

  // O áudio do sistema da gravação (fase 3a): `getDisplayMedia` no renderer vira o loopback do
  // Windows, a cópia do que vai para o alto-falante. A tela vem junto e o renderer descarta o vídeo.
  win.webContents.session.setDisplayMediaRequestHandler((_request, callback) => {
    void desktopCapturer
      .getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then(([screen]) => callback(screen ? { video: screen, audio: 'loopback' } : {}))
      .catch(() => callback({}));
  });

  const followTheme = () => win.setTitleBarOverlay(titleBarOverlay());
  nativeTheme.on('updated', followTheme);
  win.on('closed', () => {
    nativeTheme.off('updated', followTheme);
    mainWindow = null;
  });

  win.once('ready-to-show', () => win.show());
  void win.loadURL(rendererUrl(devServerUrl));
  return win;
}
