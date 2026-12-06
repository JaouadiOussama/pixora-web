import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/**
 * Starts the login: a full-page navigation, never an HttpClient call, so the browser follows
 * the redirects to Keycloak and back (authentication.md section 3).
 */
@Injectable({ providedIn: 'root' })
export class LoginRedirect {
  readonly #document = inject(DOCUMENT);

  start(): void {
    this.#document.location.assign('/oauth2/authorization/keycloak');
  }
}
