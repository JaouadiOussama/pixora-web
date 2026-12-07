import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '../../shared/ui/logo';
import { Auth } from '../auth/auth';

/** The app header: the logo and the signed-in username. It renders nothing for a visitor. */
@Component({
  selector: 'app-header',
  imports: [Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.75rem 1.5rem;
      background: var(--pixora-surface);
      border-bottom: 1px solid var(--pixora-border);
    }
    a {
      display: inline-block;
    }
    .username {
      font-weight: 600;
    }
  `,
  template: `
    @if (auth.user(); as user) {
      <header>
        <a routerLink="/"><app-logo /></a>
        <p>
          Signed in as <span class="username">{{ user.username }}</span>
        </p>
      </header>
    }
  `,
})
export class Header {
  protected readonly auth = inject(Auth);
}
