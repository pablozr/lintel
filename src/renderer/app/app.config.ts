import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { LINTEL_API } from './core/api';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), { provide: LINTEL_API, useFactory: () => window.api }],
};
