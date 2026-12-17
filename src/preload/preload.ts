import { contextBridge, ipcRenderer } from 'electron';
import { appChannels, type LintelApi } from '../shared/contracts';

const api: LintelApi = {
  app: {
    version: () => ipcRenderer.invoke(appChannels.version),
  },
};

contextBridge.exposeInMainWorld('api', api);
