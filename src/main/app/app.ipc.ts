import { appChannels, type Prerequisites } from '../../shared/contracts';
import type { IpcRegistry } from '../platform/ipc';

export interface AppIpcDeps {
  getVersion(): string;
  prerequisites(): Promise<Prerequisites>;
  setUnsaved(on: boolean): void;
}

export function registerAppIpc(ipc: IpcRegistry, deps: AppIpcDeps): void {
  ipc.handle(appChannels.version, () => deps.getVersion());
  ipc.handle(appChannels.prerequisites, () => deps.prerequisites());
  ipc.handle(appChannels.setUnsaved, (_e, on) => {
    if (typeof on !== 'boolean') throw new Error('Aviso de edição inválido.');
    deps.setUnsaved(on);
  });
}
