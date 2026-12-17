export const appChannels = {
  version: 'app:version',
} as const;

export interface AppApi {
  version(): Promise<string>;
}
