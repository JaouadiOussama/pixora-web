import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/**
 * Starts the login or the sign-up: a full-page navigation, never an HttpClient call, so the
 * browser follows the redirects to Keycloak and back (authentication.md sections 3 and 6).
 */
@Injectable({ providedIn: 'root' })
export class LoginRedirect {
  readonly #document = inject(DOCUMENT);

  start(): void {
    this.#document.location.assign('/oauth2/authorization/keycloak');
  }

  startSignUp(): void {
    this.#document.location.assign('/oauth2/signup/keycloak');
  }
}
