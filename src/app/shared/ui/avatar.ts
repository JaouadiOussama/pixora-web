import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A profile photo, or the same neutral picture for everyone who has none. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    img,
    svg {
      display: block;
      width: var(--avatar-size, 8rem);
      height: var(--avatar-size, 8rem);
      border-radius: 50%;
    }
  `,
  template: `
    @if (photo(); as src) {
      <img
        [src]="src"
        [alt]="'Profile photo of ' + username()"
        width="128"
        height="128"
        loading="lazy"
      />
    } @else {
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 96 96"
        role="img"
        [attr.aria-label]="'Profile photo of ' + username()"
      >
        <rect width="96" height="96" fill="#ddd6fe" />
        <circle cx="48" cy="38" r="16" fill="#8b5cf6" />
        <path d="M16 96c0-18 14-32 32-32s32 14 32 32z" fill="#8b5cf6" />
      </svg>
    }
  `,
})
export class Avatar {
  readonly username = input.required<string>();
  /** The address of the photo, as the API gave it. */
  readonly photo = input<string>();
}
