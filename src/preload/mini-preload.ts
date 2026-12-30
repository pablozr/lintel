import { contextBridge, ipcRenderer } from 'electron';
import { miniChannels, type MiniApi, type MiniState } from '../shared/contracts';

/** O preload da mini janela: só o que ela usa. Abrir e publicar o estado são da principal. */
const mini: Pick<MiniApi, 'current' | 'onState' | 'command' | 'close'> = {
  current: () => ipcRenderer.invoke(miniChannels.current),
  onState: (listener) => {
    const handler = (_event: unknown, state: MiniState | null) => listener(state);
    ipcRenderer.on(miniChannels.state, handler);
    return () => ipcRenderer.removeListener(miniChannels.state, handler);
  },
  command: (command) => ipcRenderer.invoke(miniChannels.command, command),
  close: () => ipcRenderer.invoke(miniChannels.close),
};

contextBridge.exposeInMainWorld('api', { mini });
