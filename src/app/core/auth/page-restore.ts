import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from './auth';
import { authGuard } from './auth-guard';
import { LoginRedirect } from './login-redirect';
import { PageReload } from './page-reload';
import { showSessionUnavailable } from './session-unavailable';

/**
 * The Back button can restore a page from the back-forward cache with the old content, even
 * after logout. A restored page hides the private content, then asks `GET /api/v1/me` again:
 * a 401 starts the login, another user reloads the page, and any other failure puts
 * `authGuard`'s error in the page's place.
 */
@Injectable({ providedIn: 'root' })
export class PageRestore {
  readonly #auth = inject(Auth);
  readonly #login = inject(LoginRedirect);
  readonly #reload = inject(PageReload);
  readonly #window = inject(DOCUMENT).defaultView;
  readonly #destroyRef = inject(DestroyRef);
  readonly #router = inject(Router);
  readonly #checking = signal(false);
  #checks = 0;
  /** The id of the user the page was showing when it was last visible. */
  #pageUser: string | undefined;

  /** A restored page is being checked, so its content must not show. */
  readonly checking = this.#checking.asReadonly();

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
    const check = ++this.#checks;
    // While the page is hidden, an earlier check has already cleared or replaced `Auth.user`.
    if (!this.#checking()) {
      this.#pageUser = this.#auth.user()?.id;
    }
    this.#checking.set(true);
    this.#auth.clear();
    await this.#auth.load();
    // A newer restore has its own check on the way: only the latest one acts.
    if (check !== this.#checks) {
      return;
    }
    if (this.#auth.status() === 'anonymous') {
      // The content stays hidden while the browser leaves for the login.
      this.#login.start();
      return;
    }
    if (this.#onGuardedPage()) {
      if (this.#auth.status() === 'unavailable') {
        await showSessionUnavailable(this.#router);
      } else if (this.#auth.user()?.id !== this.#pageUser) {
        // Someone else is signed in, or it isn't known whose page this is: start afresh.
        this.#reload.start();
        return;
      }
    }
    this.#checking.set(false);
  }

  #onGuardedPage(): boolean {
    const route = this.#router.routerState.snapshot.root.firstChild?.routeConfig;
    return route?.canActivate?.includes(authGuard) ?? false;
  }
}
