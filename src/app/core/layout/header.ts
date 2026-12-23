import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '../../shared/ui/logo';
import { Auth } from '../auth/auth';
import { Logout } from '../auth/logout';

/** The app header: logo, signed-in username, My profile, My account and Log out. Nothing for a visitor. */
@Component({
  selector: 'app-header',
  imports: [Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem 1.5rem;
      padding: 0.75rem 1.5rem;
      background: var(--pixora-surface);
      border-bottom: 1px solid var(--pixora-border);
    }
    a {
      display: inline-block;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1.5rem;
    }
    p {
      margin: 0;
    }
    button {
      font: inherit;
      cursor: pointer;
    }
    .username {
      font-weight: 600;
    }
  `,
  template: `
    @if (auth.user(); as user) {
      <header>
        <a routerLink="/"><app-logo /></a>
        <nav aria-label="Account">
          <p>
            Signed in as <span class="username">{{ user.username }}</span>
          </p>
          <a [routerLink]="['/u', user.username]">My profile</a>
          <a routerLink="/account">My account</a>
          <button type="button" (click)="logout.start()">Log out</button>
        </nav>
      </header>
    }
  `,
})
export class Header {
  protected readonly auth = inject(Auth);
  protected readonly logout = inject(Logout);
}
