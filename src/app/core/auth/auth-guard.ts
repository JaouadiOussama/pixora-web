import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';
import { redirectToSessionUnavailable } from './session-unavailable';

/**
 * Lets a page render only for a known user; without a session it starts the login. The session
 * is asked on every navigation, not only the first: it may have ended in another tab, and the
 * user held in memory would still show private content. A check that fails for another reason
 * shows an error with a retry instead of the page.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  const login = inject(LoginRedirect);
  const router = inject(Router);

  await auth.load();
  if (auth.status() === 'unavailable') {
    return redirectToSessionUnavailable(router, state.url);
  }
  if (auth.status() === 'anonymous') {
    login.start();
  }
  return auth.signedIn();
};
