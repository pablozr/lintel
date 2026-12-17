export const settingsChannels = {
  get: 'settings:get',
  setDefaultRoot: 'settings:set-default-root',
  chooseFolder: 'settings:choose-folder',
} as const;

export interface Settings {
  /** Onde os projetos novos são criados. */
  defaultRoot: string;
}

export interface SettingsApi {
  get(): Promise<Settings>;
  setDefaultRoot(path: string): Promise<Settings>;
  /** Abre o seletor de pasta do sistema. Devolve null se o usuário cancelar. */
  chooseFolder(): Promise<string | null>;
}
