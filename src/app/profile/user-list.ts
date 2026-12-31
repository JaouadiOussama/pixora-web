import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { listFollowers, listFollowing, type UserSummary } from '../api';
import { Avatar } from '../shared/ui/avatar';

const lists = {
  followers: { heading: 'Followers', empty: 'No followers yet.', read: listFollowers },
  following: { heading: 'Following', empty: 'Not following anyone yet.', read: listFollowing },
};

/**
 * What has been read of one list. Each address gets its own, so an answer that comes after the
 * address changed stays in the old one, which nothing shows.
 */
class Pages {
  readonly people = signal<readonly UserSummary[]>([]);
  /** `more` means there is a page to ask for, and `missing` that there is no such account. */
  readonly state = signal<'more' | 'loading' | 'complete' | 'failed' | 'missing'>('more');
  #cursor: string | undefined;

  constructor(
    private readonly read: typeof listFollowers | typeof listFollowing,
    private readonly username: string,
  ) {}

  /** Asks for the next page, which after a failure is the one that failed. One at a time. */
  async load(): Promise<void> {
    if (this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    const { data, response } = await this.read({
      path: { username: this.username },
      query: { limit: 20, cursor: this.#cursor },
    });
    if (data) {
      this.people.update((people) => [...people, ...data.items]);
      this.#cursor = data.nextCursor;
      this.state.set(data.nextCursor ? 'more' : 'complete');
    } else if (response?.status !== 401) {
      // On a 401 the login is starting: there is nothing to try again, so the loading sign stays.
      this.state.set(response?.status === 404 ? 'missing' : 'failed');
    }
  }
}

/** Who follows a user (`/u/<username>/followers`), or whom they follow (`.../following`). */
@Component({
  selector: 'app-user-list',
  imports: [Avatar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      max-width: 30rem;
      margin: 0 auto;
      padding: 2rem 1.5rem;
      text-align: center;
    }
    ul {
      padding: 0;
      list-style: none;
      text-align: start;
    }
    li a {
      --avatar-size: 3rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0;
      color: inherit;
      text-decoration: none;
    }
    app-avatar {
      flex: none;
    }
    .username {
      display: block;
      font-weight: 600;
    }
    .name {
      display: block;
      color: var(--pixora-muted);
    }
    .end {
      height: 1px;
    }
    .error {
      color: var(--pixora-error);
    }
  `,
  template: `
    <section>
      <h1 #title tabindex="-1">{{ list.heading }}</h1>
      @let shown = pages();
      @if (shown.state() === 'missing') {
        <p>This profile doesn't exist.</p>
        <a routerLink="/">Go to the start page</a>
      } @else {
        <ul>
          @for (person of shown.people(); track person.id) {
            <li>
              <a #link [routerLink]="['/u', person.username]">
                <app-avatar [username]="person.username" [photo]="person.photo?.smallUrl" />
                <span>
                  <span class="username">{{ person.username }}</span>
                  @if (person.displayName) {
                    <span class="name" dir="auto">{{ person.displayName }}</span>
                  }
                </span>
              </a>
            </li>
          }
        </ul>
        @switch (shown.state()) {
          @case ('more') {
            <div #end class="end"></div>
          }
          @case ('loading') {
            <p role="status">Loading the list…</p>
          }
          @case ('failed') {
            <p role="alert" class="error">The list could not be loaded.</p>
            <button type="button" class="button" (click)="retry()">Try again</button>
          }
          @case ('complete') {
            @if (!shown.people().length) {
              <p>{{ list.empty }}</p>
            }
          }
        }
      }
    </section>
  `,
})
export class UserList {
  readonly #route = inject(ActivatedRoute);
  /** Fixed for one instance: the router makes a new one for the other list. */
  protected readonly list = lists[this.#route.snapshot.data['list'] as keyof typeof lists];
  protected readonly pages = toSignal(
    this.#route.paramMap.pipe(
      map((params) => {
        const pages = new Pages(this.list.read, params.get('username') ?? '');
        void pages.load();
        return pages;
      }),
    ),
    { requireSync: true },
  );
  private readonly end = viewChild<ElementRef<Element>>('end');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly links = viewChildren<ElementRef<HTMLElement>>('link');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const pages = this.pages();
      const end = this.end();
      // The observer only reports changes. So observe again after each page: a window that the
      // people don't fill still has the end in view.
      pages.people();
      if (!end) {
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        // Not after a failure: then only "Try again" asks.
        if (entries.some((entry) => entry.isIntersecting) && pages.state() === 'more') {
          void pages.load();
        }
      });
      observer.observe(end.nativeElement);
      onCleanup(() => {
        observer.disconnect();
      });
    });
  }
  /**
   * The button goes away, so the focus first moves to what stays: the last person shown, before
   * the ones to come, or the heading when there is nobody.
   */
  protected retry(): void {
    (this.links().at(-1) ?? this.title()).nativeElement.focus();
    void this.pages().load();
  }
}
