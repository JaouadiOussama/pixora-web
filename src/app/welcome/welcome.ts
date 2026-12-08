import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LoginRedirect } from '../core/auth/login-redirect';
import { Logo } from '../shared/ui/logo';

/** The public page a signed-out visitor sees. It holds no private content. */
@Component({
  selector: 'app-welcome',
  imports: [Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5rem;
      padding: 4rem 1.5rem;
      text-align: center;
    }
    h1 {
      margin: 0;
    }
    app-logo {
      --logo-height: 4rem;
    }
    .actions {
      display: flex;
      gap: 1rem;
    }
    p {
      margin: 0;
      color: var(--pixora-muted);
    }
  `,
  template: `
    <section>
      <h1><app-logo /></h1>
      <p>Share your photos with the people you care about.</p>
      <div class="actions">
        <button type="button" class="button" (click)="login.start()">Log in</button>
        <button type="button" class="button" (click)="login.startSignUp()">Sign up</button>
      </div>
    </section>
  `,
})
export class Welcome {
  protected readonly login = inject(LoginRedirect);
}
