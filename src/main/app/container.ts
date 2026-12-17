import { app, ipcMain } from 'electron';
import { registerAppIpc } from './app.ipc';

/** Único lugar que instancia adapters e registra os handlers de IPC (ADR-0004). */
export function registerIpc(): void {
  registerAppIpc(ipcMain, { getVersion: () => app.getVersion() });
}
