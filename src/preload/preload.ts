import { contextBridge, ipcRenderer } from 'electron';
import { appChannels, jobsChannels, projectsChannels, settingsChannels, type LintelApi } from '../shared/contracts';

const api: LintelApi = {
  app: {
    version: () => ipcRenderer.invoke(appChannels.version),
    prerequisites: () => ipcRenderer.invoke(appChannels.prerequisites),
  },
  projects: {
    list: () => ipcRenderer.invoke(projectsChannels.list),
    create: (input) => ipcRenderer.invoke(projectsChannels.create, input),
    open: (id) => ipcRenderer.invoke(projectsChannels.open, id),
    rename: (id, name) => ipcRenderer.invoke(projectsChannels.rename, id, name),
    archive: (id) => ipcRenderer.invoke(projectsChannels.archive, id),
    history: (id, stage) => ipcRenderer.invoke(projectsChannels.history, id, stage),
    restore: (id, stage, hash) => ipcRenderer.invoke(projectsChannels.restore, id, stage, hash),
  },
  settings: {
    get: () => ipcRenderer.invoke(settingsChannels.get),
    setDefaultRoot: (path) => ipcRenderer.invoke(settingsChannels.setDefaultRoot, path),
    chooseFolder: () => ipcRenderer.invoke(settingsChannels.chooseFolder),
  },
  jobs: {
    list: () => ipcRenderer.invoke(jobsChannels.list),
    retry: (id) => ipcRenderer.invoke(jobsChannels.retry, id),
  },
};

contextBridge.exposeInMainWorld('api', api);
