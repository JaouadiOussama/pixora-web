import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Auth } from '../core/auth/auth';

/** The signed-in user's own account: the username and email from `GET /api/v1/me`. */
@Component({
  selector: 'app-account',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      padding: 2rem 1.5rem;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.5rem;
    }
    dt {
      color: var(--pixora-muted);
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
  `,
  template: `
    @if (auth.user(); as user) {
      <section>
        <h1>My account</h1>
        <dl>
          <dt>Username</dt>
          <dd>{{ user.username }}</dd>
          <dt>Email</dt>
          <dd>{{ user.email }}</dd>
        </dl>
      </section>
    }
  `,
})
export class Account {
  protected readonly auth = inject(Auth);
}
