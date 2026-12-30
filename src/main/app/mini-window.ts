import { BrowserWindow, ipcMain, nativeTheme, screen, type IpcMainInvokeEvent } from 'electron';
import { miniChannels } from '../../shared/contracts';
import { appWindows } from '../platform/ipc';
import { registerMiniIpc } from './mini.ipc';
import { lockNavigation, rendererUrl, secureWebPreferences, showMainWindow } from './window';

const WIDTH = 340;
const HEIGHT = 144;
const MARGIN = 16;

/** Liga a mini janela de gravação à principal. Fechar a mini não mexe na gravação. */
export function setupMiniWindow(main: BrowserWindow, devServerUrl: string | undefined): void {
  let mini: BrowserWindow | null = null;
  const send = (win: BrowserWindow | null, channel: string, payload: unknown) => {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  };
  const close = () => {
    if (mini && !mini.isDestroyed()) mini.destroy();
  };
  const open = () => {
    if (mini) {
      mini.showInactive();
    } else {
      mini = create(main, devServerUrl);
      // Tela caída não volta: destruída, o botão cria outra. A gravação é da principal e segue.
      mini.webContents.on('render-process-gone', close);
      mini.on('closed', () => {
        mini = null;
        send(main, miniChannels.visibility, false);
      });
    }
    send(main, miniChannels.visibility, true);
  };

  // A principal fechada (ou recarregada, o que derruba a captura) não pode deixar a mini para trás.
  main.on('closed', close);
  main.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) close();
  });
  main.webContents.on('render-process-gone', close);

  const sender = (event: unknown) => (event as IpcMainInvokeEvent).sender;
  registerMiniIpc(appWindows.guard(ipcMain), {
    isMain: (event) => !main.isDestroyed() && sender(event) === main.webContents,
    isMini: (event) => !!mini && !mini.isDestroyed() && sender(event) === mini.webContents,
    open,
    close,
    showMain: showMainWindow,
    toMain: (channel, payload) => send(main, channel, payload),
    toMini: (channel, payload) => send(mini, channel, payload),
  });
}

function create(main: BrowserWindow, devServerUrl: string | undefined): BrowserWindow {
  const { workArea } = screen.getDisplayMatching(main.getBounds());
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x: workArea.x + workArea.width - WIDTH - MARGIN,
    y: workArea.y + workArea.height - HEIGHT - MARGIN,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d0e0f' : '#ebe9e2',
    title: 'Lintel: gravando',
    show: false,
    // Só os canais que a mini usa.
    webPreferences: secureWebPreferences('mini-preload.js'),
  });
  // Acima também de chamada em tela cheia.
  win.setAlwaysOnTop(true, 'screen-saver');
  appWindows.add(win.webContents);
  lockNavigation(win, devServerUrl);
  // Sem roubar o foco da chamada.
  win.once('ready-to-show', () => win.showInactive());
  void win.loadURL(`${rendererUrl(devServerUrl)}#mini`);
  return win;
}
