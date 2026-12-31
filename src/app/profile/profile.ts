import { ChangeDetectionStrategy, Component, inject, linkedSignal, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { getUserProfile, type UserProfile } from '../api';
import { Auth } from '../core/auth/auth';
import { Avatar } from '../shared/ui/avatar';
import { FollowButton } from './follow-button';

/** A user's public profile, read by the username in the address (`/u/<username>`). */
@Component({
  selector: 'app-profile',
  imports: [Avatar, FollowButton, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      padding: 2rem 1.5rem;
    }
    article {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      text-align: center;
    }
    h1,
    p {
      margin: 0;
    }
    .username {
      color: var(--pixora-muted);
    }
    .counts {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0 1rem;
    }
    .counts a {
      color: var(--pixora-primary);
    }
    .bio {
      white-space: pre-wrap;
    }
    a.button {
      text-decoration: none;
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
      @switch (profile.status()) {
        @case ('resolved') {
          @if (profile.value(); as user) {
            <article>
              <app-avatar [username]="user.username" [photo]="user.photo?.url" />
              @if (user.displayName) {
                <h1 dir="auto">{{ user.displayName }}</h1>
                <p class="username">{{ user.username }}</p>
              } @else {
                <h1>{{ user.username }}</h1>
              }
              @if (user.bio) {
                <p class="bio" dir="auto">{{ user.bio }}</p>
              }
              @let followers = followersOf(user);
              <p class="counts">
                <a [routerLink]="['/u', user.username, 'followers']"
                  >{{ inEnglish(followers) }} follower{{ followers === 1 ? '' : 's' }}</a
                >&ngsp;<a [routerLink]="['/u', user.username, 'following']"
                  >{{ inEnglish(user.followingCount) }} following</a
                >
              </p>
              @if (user.id === auth.user()?.id) {
                <a class="button" routerLink="/profile/edit">Edit profile</a>
              } @else {
                <app-follow-button [user]="user" [(following)]="following" />
              }
            </article>
          } @else {
            <p>This profile doesn't exist.</p>
            <a routerLink="/">Go to the start page</a>
          }
        }
        @case ('error') {
          <p role="alert" class="error">The profile could not be loaded.</p>
          <button type="button" (click)="profile.reload()">Try again</button>
        }
        @default {
          <p role="status">Loading profile…</p>
        }
      }
    </section>
  `,
})
export class Profile {
  protected readonly auth = inject(Auth);
  readonly #username = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('username') ?? '')),
    { requireSync: true },
  );

  /** The profile; `undefined` once loaded means no account has this username (a 404). */
  protected readonly profile = resource<UserProfile | undefined, string>({
    params: this.#username,
    loader: async ({ params: username }) => {
      const { data, response } = await getUserProfile({ path: { username } });
      if (data) {
        return data;
      }
      if (response?.status === 404) {
        return undefined;
      }
      throw new Error('The profile could not be loaded.');
    },
  });

  /** Whether you follow the person shown. The button changes it; loading a profile resets it. */
  protected readonly following = linkedSignal(
    () => this.profile.hasValue() && this.profile.value().followedByMe,
  );

  /** The loaded count, moved by what the button has changed since, so it goes back with it. */
  protected followersOf(user: UserProfile): number {
    return user.followerCount + Number(this.following()) - Number(user.followedByMe);
  }

  /** The full number with commas, whatever the browser's language is. */
  protected inEnglish(count: number): string {
    return count.toLocaleString('en-US');
  }
}
