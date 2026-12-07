import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The Pixora wordmark, the same drawing as the Keycloak login theme's `logo.svg`. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    svg {
      display: block;
      height: var(--logo-height, 2.5rem);
      width: auto;
    }
  `,
  template: `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64" role="img" aria-label="Pixora">
      <rect x="2" y="8" width="48" height="48" rx="14" fill="#6d28d9" />
      <circle cx="26" cy="32" r="11" fill="none" stroke="#ffffff" stroke-width="5" />
      <circle cx="40" cy="20" r="3.5" fill="#ffffff" />
      <text
        x="62"
        y="46"
        font-family="Inter, 'Segoe UI', Helvetica, Arial, sans-serif"
        font-size="38"
        font-weight="700"
        letter-spacing="-1"
        fill="#1f1b2e"
      >
        Pixora
      </text>
    </svg>
  `,
})
export class Logo {}
