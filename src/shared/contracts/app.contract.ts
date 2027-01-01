export const appChannels = {
  version: 'app:version',
  prerequisites: 'app:prerequisites',
  setUnsaved: 'app:unsaved',
} as const;

export interface Prerequisites {
  /** Versão do git do sistema, ou null se ele não foi encontrado. */
  git: string | null;
}

export interface AppApi {
  version(): Promise<string>;
  prerequisites(): Promise<Prerequisites>;
  /** Há uma edição por salvar na tela: fechar a janela pergunta antes. */
  setUnsaved(on: boolean): Promise<void>;
}
