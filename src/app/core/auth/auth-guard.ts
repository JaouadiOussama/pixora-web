import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';

/** Lets a page render only for a known user; without a session it starts the login. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const login = inject(LoginRedirect);

  if (!auth.signedIn()) {
    await auth.load();
  }
  if (auth.status() === 'anonymous') {
    login.start();
  }
  return auth.signedIn();
};
