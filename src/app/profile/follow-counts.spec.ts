import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import type { UserProfile } from '../api';
import { Auth } from '../core/auth/auth';
import { LoginRedirect } from '../core/auth/login-redirect';
import { provideApi } from '../core/provide-api';
import { Profile } from './profile';

const sara: UserProfile = {
  id: 'u-2',
  username: 'sara.k',
  followedByMe: false,
  followerCount: 12,
  followingCount: 30,
};
const me: UserProfile = { ...sara, id: 'u-1', username: 'me', followingCount: 4 };
const tom: UserProfile = { ...sara, id: 'u-3', username: 'tom_87', followerCount: 7 };

/** A request is sent a few ticks after what caused it. */
function request(http: HttpTestingController, url: string) {
  return vi.waitFor(() => http.expectOne(url));
}

/** The page of `profile`, seen by the signed-in user `me`. */
async function open(profile: UserProfile = sara) {
  const view = await render('<router-outlet />', {
    imports: [RouterOutlet],
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([{ path: 'u/:username', component: Profile }]),
      { provide: LoginRedirect, useValue: { start: vi.fn() } },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  const http = injector.get(HttpTestingController);
  const router = injector.get(Router);
  const signedIn = injector.get(Auth).load();
  (await request(http, '/api/v1/me')).flush({ id: me.id, username: 'me', email: 'me@example.com' });
  await signedIn;

  const visit = async (next: UserProfile) => {
    await router.navigateByUrl(`/u/${next.username}`);
    (await request(http, `/api/v1/users/${next.username}`)).flush(next);
    await screen.findByRole('heading', { level: 1, name: next.username });
  };
  await visit(profile);
  return { http, router, view, visit };
}

type Page = Awaited<ReturnType<typeof open>>;

/** Lets the page act on what just happened: a generated call resolves a few ticks after it. */
async function settle({ view }: Page) {
  await new Promise((resolve) => setTimeout(resolve));
  await view.fixture.whenStable();
}

async function click({ view }: Page, name: 'Follow' | 'Unfollow') {
  fireEvent.click(screen.getByRole('button', { name }));
  await view.fixture.whenStable();
}

async function answer(page: Page, status: number) {
  const call = await request(page.http, `/api/v1/me/following/${sara.id}`);
  call.flush(status === 204 ? null : { status }, { status, statusText: String(status) });
  await settle(page);
}

/** What the page says for a count, or nothing when it says something else. */
const shows = (text: string) => screen.queryByText(text) !== null;

describe('Follower and following counts', () => {
  it.each([
    {
      whose: "someone else's",
      profile: sara,
      followers: '12 followers',
      following: '30 following',
    },
    { whose: 'your own', profile: me, followers: '12 followers', following: '4 following' },
  ])('shows both counts on $whose profile', async ({ profile, followers, following }) => {
    await open(profile);

    expect(shows(followers)).toBe(true);
    expect(shows(following)).toBe(true);
  });

  it.each([0, 12])('links both counts to their list, also at %i', async (count) => {
    await open({ ...sara, followerCount: count, followingCount: count });

    const followers = screen.getByRole('link', { name: `${String(count)} followers` });
    const following = screen.getByRole('link', { name: `${String(count)} following` });
    expect(followers.getAttribute('href')).toBe('/u/sara.k/followers');
    expect(following.getAttribute('href')).toBe('/u/sara.k/following');
  });

  it('shows "0 followers" and "0 following"', async () => {
    await open({ ...sara, followerCount: 0, followingCount: 0 });

    expect(shows('0 followers')).toBe(true);
    expect(shows('0 following')).toBe(true);
  });

  it('says "1 follower" and "1 following" for exactly one', async () => {
    await open({ ...sara, followerCount: 1, followingCount: 1 });

    expect(shows('1 follower')).toBe(true);
    expect(shows('1 following')).toBe(true);
  });

  it.each([
    { click1: 'Follow', followedByMe: false, before: 0, shown: '1 follower' },
    { click1: 'Unfollow', followedByMe: true, before: 2, shown: '1 follower' },
    { click1: 'Follow', followedByMe: false, before: 12, shown: '13 followers' },
    { click1: 'Unfollow', followedByMe: true, before: 12, shown: '11 followers' },
    { click1: 'Follow', followedByMe: false, before: 999, shown: '1,000 followers' },
  ] as const)(
    'shows "$shown" at once on $click1 with $before, without reading the profile again',
    async ({ click1, followedByMe, before, shown }) => {
      const page = await open({ ...sara, followedByMe, followerCount: before });

      await click(page, click1);

      expect(shows(shown)).toBe(true);
      expect(shows('30 following')).toBe(true);
      await answer(page, 204);
      expect(shows(shown)).toBe(true);
      page.http.expectNone(`/api/v1/users/${sara.username}`);
    },
  );

  it('ends at the first number after Follow and then Unfollow', async () => {
    const page = await open();

    await click(page, 'Follow');
    await answer(page, 204);
    await click(page, 'Unfollow');
    await answer(page, 204);

    expect(shows('12 followers')).toBe(true);
  });

  it('reads your own profile again after you follow someone', async () => {
    const page = await open(me);
    await page.visit(sara);
    await click(page, 'Follow');
    await answer(page, 204);

    await page.visit({ ...me, followingCount: 5 });

    expect(shows('5 following')).toBe(true);
  });

  it.each([
    { click1: 'Follow', followedByMe: false, status: 503 },
    { click1: 'Unfollow', followedByMe: true, status: 503 },
    { click1: 'Follow', followedByMe: false, status: 401 },
    { click1: 'Unfollow', followedByMe: true, status: 401 },
  ] as const)(
    'puts the count back after $click1 fails with a $status',
    async ({ click1, followedByMe, status }) => {
      const page = await open({ ...sara, followedByMe });

      await click(page, click1);
      await answer(page, status);

      expect(shows('12 followers')).toBe(true);
    },
  );

  describe('with a German browser', () => {
    beforeEach(() => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE');
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE']);
      // jsdom's `Intl` ignores `navigator`, so the default locale is faked too.
      const format = Reflect.get(Number.prototype, 'toLocaleString');
      vi.spyOn(Number.prototype, 'toLocaleString').mockImplementation(function (
        this: number,
        locales,
        options,
      ) {
        return format.call(this, locales ?? 'de-DE', options);
      });
    });
    afterEach(() => vi.restoreAllMocks());

    it.each([
      { count: 999, text: '999' },
      { count: 1000, text: '1,000' },
      { count: 12345, text: '12,345' },
    ])('shows $count as "$text" in both counts', async ({ count, text }) => {
      await open({ ...sara, followerCount: count, followingCount: count });

      expect(shows(`${text} followers`)).toBe(true);
      expect(shows(`${text} following`)).toBe(true);
    });
  });

  it.each([204, 503])("keeps the next profile's count when a late %i arrives", async (status) => {
    const page = await open();
    await click(page, 'Follow');
    const warn = vi.spyOn(console, 'warn');

    await page.visit(tom);
    await answer(page, status);

    expect(shows('7 followers')).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("shows no counts for a profile that doesn't exist", async () => {
    const page = await open();

    await page.router.navigateByUrl('/u/nobody');
    (await request(page.http, '/api/v1/users/nobody')).flush(
      { status: 404 },
      { status: 404, statusText: 'Not Found' },
    );
    await screen.findByText("This profile doesn't exist.");

    expect(screen.queryByText(/followers?|following/)).toBeNull();
  });
});
