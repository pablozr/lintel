import { appChannels } from '../../shared/contracts';

export interface IpcRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

export interface AppIpcDeps {
  getVersion(): string;
}

export function registerAppIpc(ipc: IpcRegistry, deps: AppIpcDeps): void {
  ipc.handle(appChannels.version, () => deps.getVersion());
}
