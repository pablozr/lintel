import { settingsChannels, type Appearance, type Settings, type ThemeChoice } from '../../shared/contracts';
import { expectString, type IpcRegistry } from '../platform/ipc';
import { readAppearance, type SettingsFile } from '../platform/settings';

export interface SettingsIpcDeps {
  settings: SettingsFile;
  /** Troca o tema da janela na hora. */
  applyTheme(theme: ThemeChoice): void;
  /** Liga ou desliga o aviso de chamada na hora. */
  detectCalls(on: boolean): void;
  chooseFolder(): Promise<string | null>;
}

export function registerSettingsIpc(ipc: IpcRegistry, deps: SettingsIpcDeps): void {
  const view = (): Settings => {
    const { defaultRoot, appearance, denoise, detectCalls } = deps.settings.get();
    return { defaultRoot, appearance, denoise, detectCalls };
  };
  ipc.handle(settingsChannels.get, view);
  ipc.handle(settingsChannels.setDefaultRoot, (_e, path) => {
    const root = expectString(path, 'pasta').trim();
    if (!root) throw new TypeError('Escolha uma pasta.');
    deps.settings.update({ defaultRoot: root });
    return view();
  });
  ipc.handle(settingsChannels.chooseFolder, () => deps.chooseFolder());
  ipc.handle(settingsChannels.setAppearance, (_e, value) => {
    const { appearance } = readAppearance(value);
    if (!appearance) throw new TypeError('Aparência inválida.');
    deps.settings.update({ appearance: appearance satisfies Appearance });
    deps.applyTheme(appearance.theme);
    return view();
  });
  ipc.handle(settingsChannels.setDenoise, (_e, on) => {
    if (typeof on !== 'boolean') throw new TypeError('Redução de ruído inválida.');
    deps.settings.update({ denoise: on });
    return view();
  });
  ipc.handle(settingsChannels.setDetectCalls, (_e, on) => {
    if (typeof on !== 'boolean') throw new TypeError('Aviso de chamada inválido.');
    deps.settings.update({ detectCalls: on });
    deps.detectCalls(on);
    return view();
  });
}
