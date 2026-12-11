import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';

/**
 * The Back button can restore a page from the back-forward cache with the old content, even
 * after logout. A restored page hides the private content, then asks `GET /api/v1/me` again:
 * a 401 starts the login.
 */
@Injectable({ providedIn: 'root' })
export class PageRestore {
  readonly #auth = inject(Auth);
  readonly #login = inject(LoginRedirect);
  readonly #window = inject(DOCUMENT).defaultView;
  readonly #destroyRef = inject(DestroyRef);

  watch(): void {
    const onPageshow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void this.#recheck();
      }
    };
    this.#window?.addEventListener('pageshow', onPageshow);
    this.#destroyRef.onDestroy(() => this.#window?.removeEventListener('pageshow', onPageshow));
  }

  async #recheck(): Promise<void> {
    this.#auth.clear();
    await this.#auth.load();
    if (this.#auth.status() === 'anonymous') {
      this.#login.start();
    }
  }
}
