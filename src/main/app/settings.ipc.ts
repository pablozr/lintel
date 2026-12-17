import { settingsChannels, type Settings } from '../../shared/contracts';
import { expectString, type IpcRegistry } from '../platform/ipc';
import type { SettingsFile } from '../platform/settings';

export interface SettingsIpcDeps {
  settings: SettingsFile;
  chooseFolder(): Promise<string | null>;
}

export function registerSettingsIpc(ipc: IpcRegistry, deps: SettingsIpcDeps): void {
  const view = (): Settings => ({ defaultRoot: deps.settings.get().defaultRoot });
  ipc.handle(settingsChannels.get, view);
  ipc.handle(settingsChannels.setDefaultRoot, (_e, path) => {
    const root = expectString(path, 'pasta').trim();
    if (!root) throw new TypeError('Escolha uma pasta.');
    deps.settings.update({ defaultRoot: root });
    return view();
  });
  ipc.handle(settingsChannels.chooseFolder, () => deps.chooseFolder());
}
