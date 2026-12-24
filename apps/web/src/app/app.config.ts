import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideApiClient, provideSignIn } from './auth/auth';
import { provideTranslations } from './i18n/translations';
import { providePageTitles } from './layout/page-title';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideSignIn(),
    provideApiClient(),
    provideRouter(routes),
    providePageTitles(),
    provideTranslations(),
  ],
};
