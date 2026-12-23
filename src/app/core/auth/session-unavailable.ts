import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RedirectCommand, Route, Router } from '@angular/router';

const path = 'session-unavailable';

/**
 * Takes the place of a guarded page when the session check fails, so no earlier page stays on
 * screen. The address stays the one that was asked for, so a reload tries that page again.
 */
export function redirectToSessionUnavailable(router: Router, returnUrl: string): RedirectCommand {
  return new RedirectCommand(router.createUrlTree([`/${path}`], { queryParams: { returnUrl } }), {
    browserUrl: returnUrl,
  });
}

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
  component: SessionUnavailable,
};
