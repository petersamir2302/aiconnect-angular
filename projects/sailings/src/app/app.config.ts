import { provideBrowserGlobalErrorListeners } from '@angular/core';
import type { ApplicationConfig } from '@angular/core';
import { provideAiConnect } from 'ngx-aiconnect';
import { SITE_KEY } from './site-key';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideAiConnect({ siteKey: SITE_KEY })],
};
