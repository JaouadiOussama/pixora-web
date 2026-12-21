import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A profile photo. Every profile shows the same neutral picture until photos can be uploaded. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    svg {
      display: block;
      width: var(--avatar-size, 8rem);
      height: var(--avatar-size, 8rem);
      border-radius: 50%;
    }
  `,
  template: `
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
  `,
})
export class Avatar {
  readonly username = input.required<string>();
}
