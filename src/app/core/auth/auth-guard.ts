import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';

/**
 * Lets a page render only for a known user; without a session it starts the login. The session
 * is asked on every navigation, not only the first: it may have ended in another tab, and the
 * user held in memory would still show private content.
 */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const login = inject(LoginRedirect);

  await auth.load();
  if (auth.status() === 'anonymous') {
    login.start();
  }
  return auth.signedIn();
};
