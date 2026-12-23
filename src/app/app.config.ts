import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideAuth } from './core/auth/provide-auth';
import { provideKeepIndexHtmlLocation } from './core/keep-index-html-location';
import { provideApi } from './core/provide-api';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideKeepIndexHtmlLocation(),
    provideApi(),
    provideAuth(),
  ],
};
