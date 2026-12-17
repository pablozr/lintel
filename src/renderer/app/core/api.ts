import { InjectionToken } from '@angular/core';
import type { LintelApi } from '../../../shared/contracts';

/** `window.api` do preload. Nos testes, troque por um falso (ADR-0003). */
export const LINTEL_API = new InjectionToken<LintelApi>('LINTEL_API');

declare global {
  interface Window {
    api: LintelApi;
  }
}
