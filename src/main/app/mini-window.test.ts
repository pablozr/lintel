import { expect, it, vi } from 'vitest';
import { miniChannels } from '../../shared/contracts';
import { appWindows } from '../platform/ipc';
import { setupMiniWindow } from './mini-window';

const { windows, handlers, FakeWindow } = vi.hoisted(() => {
  const windows: InstanceType<typeof FakeWindow>[] = [];
  class Emitter {
    private readonly on_ = new Map<string, () => void>();
    on(event: string, listener: () => void) {
      this.on_.set(event, listener);
    }
    once() {}
    emit(event: string) {
      this.on_.get(event)?.();
    }
  }
  class FakeWindow extends Emitter {
    destroyed = false;
    webContents = Object.assign(new Emitter(), { send: vi.fn(), setWindowOpenHandler: () => undefined });
    constructor(readonly options: { webPreferences?: { preload?: string } }) {
      super();
      windows.push(this);
    }
    isDestroyed = () => this.destroyed;
    destroy() {
      this.destroyed = true;
      this.emit('closed');
    }
    getBounds = () => ({ x: 0, y: 0, width: 1, height: 1 });
    setAlwaysOnTop() {}
    showInactive() {}
    loadURL = async () => undefined;
  }
  return { windows, handlers: new Map<string, (event: unknown) => unknown>(), FakeWindow };
});

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  ipcMain: { handle: (channel: string, listener: (event: unknown) => unknown) => handlers.set(channel, listener) },
  nativeTheme: {},
  screen: { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 800, height: 600 } }) },
  desktopCapturer: {},
  shell: {},
  protocol: {},
  net: {},
}));

it('destrói a mini cuja tela caiu, e o botão cria outra', () => {
  const main = new FakeWindow({});
  appWindows.add(main.webContents as never);
  setupMiniWindow(main as never, undefined);
  const open = () => handlers.get(miniChannels.open)!({ sender: main.webContents });
  open();
  const mini = windows[1]!;
  expect(mini.options.webPreferences?.preload).toMatch(/mini-preload\.js$/);
  mini.webContents.emit('render-process-gone');
  expect(mini.destroyed).toBe(true);
  expect(main.destroyed).toBe(false);
  expect(main.webContents.send).toHaveBeenLastCalledWith(miniChannels.visibility, false);
  open();
  expect(windows).toHaveLength(3);
});
