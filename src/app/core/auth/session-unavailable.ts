import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, CanMatchFn, RedirectCommand, Route, Router } from '@angular/router';

const path = 'session-unavailable';
/** Marks the navigation to the error. It isn't saved in the history entry. */
const failedCheck = Symbol('failed session check');

/**
 * Takes the place of a guarded page when the session check fails, so no earlier page stays on
 * screen. The address stays the one that was asked for.
 */
export function redirectToSessionUnavailable(router: Router, returnUrl: string): RedirectCommand {
  return new RedirectCommand(router.createUrlTree([`/${path}`], { queryParams: { returnUrl } }), {
    browserUrl: returnUrl,
    info: failedCheck,
  });
}

/** Puts the error in place of the page on screen, under the same address. */
export function showSessionUnavailable(router: Router): Promise<boolean> {
  const { redirectTo, navigationBehaviorOptions } = redirectToSessionUnavailable(
    router,
    router.url,
  );
  return router.navigateByUrl(redirectTo, navigationBehaviorOptions);
}

/**
 * Shows the error only to this app's own redirects. The router saves this route in the history
 * entry, so a reload, Back or Forward would open the old error again: they go to the page asked
 * for instead, and its guard checks the session again.
 */
const onlyAfterAFailedCheck: CanMatchFn = () => {
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const returnUrl = navigation?.extractedUrl.queryParams['returnUrl'] as string | undefined;

  return navigation?.extras.info === failedCheck || router.parseUrl(returnUrl ?? '/');
};

/** The error for a failed session check. "Try again" repeats the navigation. */
@Component({
  selector: 'app-session-unavailable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      padding: 2rem 1.5rem;
    }
    .error {
      color: var(--pixora-error);
    }
    button {
      font: inherit;
      cursor: pointer;
    }
  `,
  template: `
    <section>
      @if (retrying()) {
        <p role="status">Trying again…</p>
      } @else {
        <p role="alert" class="error">Pixora could not check that you are signed in.</p>
      }
      <button type="button" (click)="retry()">Try again</button>
    </section>
  `,
})
export class SessionUnavailable {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  protected readonly retrying = signal(false);

  protected async retry(): Promise<void> {
    // A second navigation would cancel the first one and end its loading state too early.
    if (this.retrying()) {
      return;
    }
    this.retrying.set(true);
    try {
      await this.#router.navigateByUrl(this.#route.snapshot.queryParamMap.get('returnUrl') ?? '/');
    } finally {
      this.retrying.set(false);
    }
  }
}

/** Not lazy-loaded: its code must be there when the server is not. */
export const sessionUnavailableRoute: Route = {
  path,
  title: 'Pixora',
  canMatch: [onlyAfterAFailedCheck],
  component: SessionUnavailable,
};
