import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import type { UserPage, UserSummary } from '../api';
import { LoginRedirect } from '../core/auth/login-redirect';
import { provideApi } from '../core/provide-api';
import { UserList } from './user-list';

@Component({ template: '' })
class OtherPage {}

/** Whether the end of the list is on the screen. */
let endInView = false;
const observers = new Set<FakeIntersectionObserver>();

/** Like the browser's: reports once when it starts to observe, then only on a change. */
class FakeIntersectionObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe(): void {
    observers.add(this);
    queueMicrotask(() => {
      if (observers.has(this)) {
        this.report(endInView);
      }
    });
  }

  disconnect(): void {
    observers.delete(this);
  }

  report(isIntersecting: boolean): void {
    const entry = { isIntersecting } as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

function scrollToEnd(): void {
  endInView = true;
  observers.forEach((observer) => {
    observer.report(true);
  });
}

beforeEach(() => {
  endInView = false;
  observers.clear();
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});
afterEach(() => vi.unstubAllGlobals());

const ali: UserSummary = { id: 'u-3', username: 'ali' };
const sara: UserSummary = {
  id: 'u-2',
  username: 'sara.k',
  displayName: 'Sara K.',
  photo: { url: '/media/sara.jpg', smallUrl: '/media/sara-128.jpg' },
};
const tom: UserSummary = { id: 'u-4', username: 'tom_87' };

const cursor = 'opaque+2=';

function url(list: 'followers' | 'following', username = 'ada', after?: string): string {
  const next = after === undefined ? '' : `&cursor=${encodeURIComponent(after)}`;
  return `/api/v1/users/${username}/${list}?limit=20${next}`;
}

/** Opens `/u/ada/<list>`; the first page is left unanswered. */
async function open(list: 'followers' | 'following' = 'followers') {
  const login = { start: vi.fn() };
  const view = await render('<router-outlet />', {
    imports: [RouterOutlet],
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([
        { path: 'u/:username', component: OtherPage },
        { path: 'u/:username/followers', component: UserList, data: { list: 'followers' } },
        { path: 'u/:username/following', component: UserList, data: { list: 'following' } },
      ]),
      { provide: LoginRedirect, useValue: login },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  const http = injector.get(HttpTestingController);
  const router = injector.get(Router);
  await router.navigateByUrl(`/u/ada/${list}`);
  await view.fixture.whenStable();

  /** A request is sent a few ticks after what caused it. */
  const request = (address: string) => vi.waitFor(() => http.expectOne(address));
  /** Lets the page act on what just happened. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await view.fixture.whenStable();
  };
  const answer = async (address: string, page: UserPage) => {
    (await request(address)).flush(page);
    await settle();
  };
  const fail = async (address: string, status: number) => {
    const call = await request(address);
    if (status === 0) {
      call.error(new ProgressEvent('error'));
    } else {
      call.flush({ status }, { status, statusText: String(status) });
    }
    await settle();
  };
  return { http, router, login, request, settle, answer, fail };
}

/** The usernames shown, in order. */
function shown(): string[] {
  return screen
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('.username')?.textContent ?? '');
}

const loading = () => screen.queryByRole('status');
const tryAgain = () => screen.queryByRole('button', { name: 'Try again' });

describe('Follower and following lists', () => {
  it.each([
    { list: 'followers', heading: 'Followers' },
    { list: 'following', heading: 'Following' },
  ] as const)(
    'shows the $list under its heading, from its own endpoint',
    async ({ list, heading }) => {
      const page = await open(list);
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy();
      expect(loading()).not.toBeNull();

      await page.answer(url(list), { items: [ali] });

      expect(shown()).toEqual(['ali']);
      expect(loading()).toBeNull();
    },
  );

  it("shows a person's photo and display name, or the default picture and username", async () => {
    const page = await open();

    await page.answer(url('followers'), { items: [sara, ali] });

    const [first, second] = screen.getAllByRole('link');
    expect(first.textContent).toContain('Sara K.');
    const photo = screen.getByRole('img', { name: 'Profile photo of sara.k' });
    expect(photo.getAttribute('src')).toBe('/media/sara-128.jpg');
    expect(second.textContent.trim()).toBe('ali');
    expect(screen.getByRole('img', { name: 'Profile photo of ali' }).tagName).toBe('svg');
  });

  it("opens a person's profile", async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara] });

    fireEvent.click(screen.getByRole('link'));
    await page.settle();

    expect(page.router.url).toBe('/u/sara.k');
  });

  it('shows HTML in a display name as text', async () => {
    const page = await open();

    await page.answer(url('followers'), { items: [{ ...ali, displayName: '<img src="x">' }] });

    expect(screen.getByText('<img src="x">').getAttribute('dir')).toBe('auto');
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('shows people in the order the API gives', async () => {
    const page = await open();

    await page.answer(url('followers'), { items: [tom, ali, sara] });

    expect(shown()).toEqual(['tom_87', 'ali', 'sara.k']);
  });

  it('loads the next page with the cursor received when the end is reached', async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara], nextCursor: cursor });
    page.http.expectNone(url('followers', 'ada', cursor));

    scrollToEnd();
    const next = await page.request(url('followers', 'ada', cursor));
    await page.settle();

    expect(loading()).not.toBeNull();
    expect(shown()).toEqual(['sara.k']);
    next.flush({ items: [ali] });
    await page.settle();
    expect(shown()).toEqual(['sara.k', 'ali']);
    expect(loading()).toBeNull();
  });

  it('stops after a page without a cursor', async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara] });

    scrollToEnd();
    await page.settle();

    page.http.verify();
  });

  it("loads the next pages without scrolling while they don't fill the window", async () => {
    endInView = true;
    const page = await open();

    await page.answer(url('followers'), { items: [sara], nextCursor: '2' });
    await page.answer(url('followers', 'ada', '2'), { items: [ali], nextCursor: '3' });
    await page.answer(url('followers', 'ada', '3'), { items: [tom] });

    expect(shown()).toEqual(['sara.k', 'ali', 'tom_87']);
    page.http.verify();
  });

  it('sends one request when the end is reached twice', async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara], nextCursor: '2' });

    scrollToEnd();
    scrollToEnd();
    await page.settle();
    scrollToEnd();
    await page.settle();

    expect(page.http.match(url('followers', 'ada', '2'))).toHaveLength(1);
  });

  it.each([
    { list: 'followers', text: 'No followers yet.' },
    { list: 'following', text: 'Not following anyone yet.' },
  ] as const)('says "$text" for an empty list', async ({ list, text }) => {
    const page = await open(list);
    expect(screen.queryByText(text)).toBeNull();

    await page.answer(url(list), { items: [] });

    expect(screen.getByText(text)).toBeTruthy();
  });

  it.each([0, 503])(
    'shows the error on a %i and tries the first page again',
    async (status: number) => {
      const page = await open();

      await page.fail(url('followers'), status);

      expect(screen.getByRole('alert').textContent).toContain('The list could not be loaded.');
      expect(loading()).toBeNull();
      expect(screen.queryByText('No followers yet.')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await page.answer(url('followers'), { items: [ali] });
      expect(shown()).toEqual(['ali']);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it.each([0, 503])(
    'keeps the people after a %i and asks for the same page only on "Try again"',
    async (status: number) => {
      const page = await open();
      await page.answer(url('followers'), { items: [sara], nextCursor: '2' });
      scrollToEnd();
      await page.fail(url('followers', 'ada', '2'), status);

      scrollToEnd();
      await page.settle();

      page.http.verify();
      expect(shown()).toEqual(['sara.k']);
      expect(screen.getByRole('alert').textContent).toContain('The list could not be loaded.');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await page.answer(url('followers', 'ada', '2'), { items: [ali], nextCursor: '3' });
      await page.answer(url('followers', 'ada', '3'), { items: [tom] });
      expect(shown()).toEqual(['sara.k', 'ali', 'tom_87']);
    },
  );

  it('moves the focus to the heading on "Try again" when nobody is shown yet', async () => {
    const page = await open();
    await page.fail(url('followers'), 503);
    const button = screen.getByRole('button', { name: 'Try again' });
    button.focus();

    fireEvent.click(button);
    await page.answer(url('followers'), { items: [ali] });

    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('moves the focus to the last person shown on "Try again" for a later page', async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [ali, sara], nextCursor: '2' });
    scrollToEnd();
    await page.fail(url('followers', 'ada', '2'), 503);
    const button = screen.getByRole('button', { name: 'Try again' });
    button.focus();

    fireEvent.click(button);
    await page.answer(url('followers', 'ada', '2'), { items: [tom] });

    expect(document.activeElement).toBe(screen.getByRole('link', { name: /sara\.k/ }));
  });

  it('says the profile doesn\'t exist on a 404, with no "Try again"', async () => {
    const page = await open();

    await page.fail(url('followers'), 404);

    expect(screen.getByText("This profile doesn't exist.")).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to the start page' })).toBeTruthy();
    expect(tryAgain()).toBeNull();
    expect(screen.queryByText('No followers yet.')).toBeNull();
  });

  it('starts the login on a 401 while loading more', async () => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara], nextCursor: '2' });

    scrollToEnd();
    await page.fail(url('followers', 'ada', '2'), 401);

    expect(page.login.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tryAgain()).toBeNull();
    expect(loading()).not.toBeNull();
  });

  it.each([
    { to: 'another person', address: '/u/tom_87/followers', next: url('followers', 'tom_87') },
    { to: 'the other list', address: '/u/ada/following', next: url('following') },
  ])('starts empty and ignores a late answer after a change to $to', async ({ address, next }) => {
    const page = await open();
    await page.answer(url('followers'), { items: [sara], nextCursor: '2' });
    scrollToEnd();
    const late = await page.request(url('followers', 'ada', '2'));
    endInView = false;

    await page.router.navigateByUrl(address);
    await page.settle();

    expect(shown()).toEqual([]);
    await page.answer(next, { items: [tom] });
    late.flush({ items: [ali], nextCursor: '3' });
    await page.settle();
    expect(shown()).toEqual(['tom_87']);
    page.http.verify();
  });
});
