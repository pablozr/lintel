import { appChannels, type Prerequisites } from '../../shared/contracts';
import type { IpcRegistry } from '../platform/ipc';

export type { IpcRegistry };

export interface AppIpcDeps {
  getVersion(): string;
  prerequisites(): Promise<Prerequisites>;
}

export function registerAppIpc(ipc: IpcRegistry, deps: AppIpcDeps): void {
  ipc.handle(appChannels.version, () => deps.getVersion());
  ipc.handle(appChannels.prerequisites, () => deps.prerequisites());
}
