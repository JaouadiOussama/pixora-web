import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { Auth } from './auth';
import { PageRestore } from './page-restore';

/**
 * Restores the current user before the app shows anything, so a reload needs no password, and
 * re-checks the session when the Back button restores a page from the cache.
 */
export function provideAuth(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppInitializer(() => {
      inject(PageRestore).watch();
      return inject(Auth).load();
    }),
  ]);
}
