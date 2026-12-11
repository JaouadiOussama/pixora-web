import { HttpXsrfTokenExtractor } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/**
 * Ends the session: a full-page form POST to `/logout` with the CSRF token, never an
 * HttpClient call, so the browser follows the redirects to Keycloak and back
 * (authentication.md section 8).
 */
@Injectable({ providedIn: 'root' })
export class Logout {
  readonly #document = inject(DOCUMENT);
  readonly #xsrfToken = inject(HttpXsrfTokenExtractor);

  start(): void {
    const form = this.#document.createElement('form');
    form.method = 'post';
    form.action = '/logout';

    const csrf = this.#document.createElement('input');
    csrf.type = 'hidden';
    csrf.name = '_csrf';
    csrf.value = this.#xsrfToken.getToken() ?? '';
    form.append(csrf);

    this.#document.body.append(form);
    form.submit();
    form.remove();
  }
}
