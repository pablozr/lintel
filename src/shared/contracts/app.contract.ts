export const appChannels = {
  version: 'app:version',
  prerequisites: 'app:prerequisites',
} as const;

export interface Prerequisites {
  /** Versão do git do sistema, ou null se ele não foi encontrado. */
  git: string | null;
}

export interface AppApi {
  version(): Promise<string>;
  prerequisites(): Promise<Prerequisites>;
}
