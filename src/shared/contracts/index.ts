import type { AppApi } from './app.contract';

export * from './app.contract';

/** Tudo o que o renderer pode pedir ao main. Exposto pelo preload como `window.api`. */
export interface LintelApi {
  app: AppApi;
}
