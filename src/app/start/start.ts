import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Auth } from '../core/auth/auth';

/** Where a signed-in user lands. A placeholder until the feed exists. */
@Component({
  selector: 'app-start',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      padding: 2rem 1.5rem;
    }
    p {
      color: var(--pixora-muted);
    }
  `,
  template: `
    @if (auth.user(); as user) {
      <section>
        <h1>Welcome, {{ user.username }}</h1>
        <p>Your feed will show up here soon.</p>
      </section>
    }
  `,
})
export class Start {
  protected readonly auth = inject(Auth);
}
