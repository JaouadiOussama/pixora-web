import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { followUser, unfollowUser, type UserProfile } from '../api';

/**
 * Follows or unfollows someone else. The label changes at once and goes back if the call fails.
 * The page owns `following`, to move its follower count with it. It makes a new button for each
 * profile it loads, and a button that is gone leaves the state alone, so a late answer can't touch
 * the next profile.
 */
@Component({
  selector: 'app-follow-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
    }
    p {
      margin: 0;
    }
    .error {
      color: var(--pixora-error);
    }
  `,
  template: `
    <button type="button" class="button" (click)="toggle()">
      {{ following() ? 'Unfollow' : 'Follow' }}
    </button>
    @if (error(); as message) {
      <p role="alert" class="error">{{ message }}</p>
    }
  `,
})
export class FollowButton {
  readonly user = input.required<UserProfile>();

  readonly following = model.required<boolean>();
  protected readonly error = signal('');
  /** Not `disabled` on the button, which would lose the keyboard focus. */
  #running = false;
  readonly #destroyRef = inject(DestroyRef);

  protected async toggle(): Promise<void> {
    if (this.#running) {
      return;
    }
    this.#running = true;
    this.error.set('');
    const follow = !this.following();
    this.following.set(follow);

    const { id, username } = this.user();
    const call = follow ? followUser : unfollowUser;
    const { response } = await call({ path: { userId: id } });
    this.#running = false;

    if (response?.ok || this.#destroyRef.destroyed) {
      return;
    }
    this.following.set(!follow);
    // On a 401 the interceptor has started the login: there is nothing to say.
    if (response?.status !== 401) {
      this.error.set(`Could not ${follow ? 'follow' : 'unfollow'} ${username}. Try again.`);
    }
  }
}
