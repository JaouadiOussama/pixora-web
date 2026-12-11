import { computed, Injectable, signal } from '@angular/core';
import { type CurrentUser, getCurrentUser } from '../../api';

/** `anonymous` is a 401 from the gateway; `unavailable` is any other failure. */
export type AuthStatus = 'unknown' | 'signedIn' | 'anonymous' | 'unavailable';

/** The signed-in user, restored from the session cookie by `GET /api/v1/me`. */
@Injectable({ providedIn: 'root' })
export class Auth {
  readonly #user = signal<CurrentUser | null>(null);
  readonly #status = signal<AuthStatus>('unknown');

  readonly user = this.#user.asReadonly();
  readonly status = this.#status.asReadonly();
  readonly signedIn = computed(() => this.#status() === 'signedIn');

  /** Asks the gateway who is signed in. Never rejects: the outcome is in `status`. */
  async load(): Promise<void> {
    const { data, response } = await getCurrentUser();
    if (data) {
      this.#user.set(data);
      this.#status.set('signedIn');
      return;
    }
    this.#user.set(null);
    this.#status.set(response?.status === 401 ? 'anonymous' : 'unavailable');
  }

  /** Forgets the user, so nothing private is shown once the session is known to be gone. */
  clear(): void {
    this.#user.set(null);
    this.#status.set('anonymous');
  }
}
