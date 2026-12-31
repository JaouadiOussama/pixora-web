import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { App } from './app';
import { routes } from './app.routes';
import { LoginRedirect } from './core/auth/login-redirect';
import { provideApi } from './core/provide-api';

const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
const problem = { title: 'Unauthorized', status: 401, code: 'UNAUTHORIZED' };

async function setup() {
  const login = { start: vi.fn(), startSignUp: vi.fn() };
  const view = await render(App, {
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter(routes),
      { provide: LoginRedirect, useValue: login },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  return { login, http: injector.get(HttpTestingController), router: injector.get(Router) };
}

describe('routes', () => {
  it('shows the welcome page without a session and renders no private content', async () => {
    const { http, router } = await setup();

    await router.navigateByUrl('/welcome');

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
    http.expectNone('/api/v1/me');
  });

  it('shows the start page and the username in the header for a signed-in user', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;

    expect(await screen.findByRole('heading', { level: 1, name: /ada/ })).toBeTruthy();
    expect(screen.getByRole('banner').textContent).toContain('ada');
  });

  it('starts the login and shows no start page when the visitor is signed out', async () => {
    const { http, router, login } = await setup();

    const navigation = router.navigateByUrl('/');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await navigation;

    expect(login.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('banner')).toBeNull();
  });

  it('shows the username and email on the account page for a signed-in user', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/account');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;

    expect(await screen.findByRole('heading', { level: 1, name: 'My account' })).toBeTruthy();
    expect(screen.getByText('ada', { selector: 'dd' })).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
  });

  it('starts the login and shows no account details when the visitor is signed out', async () => {
    const { http, router, login } = await setup();

    const navigation = router.navigateByUrl('/account');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await navigation;

    expect(login.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByText('ada@example.com')).toBeNull();
  });

  it("opens the signed-in user's profile from the header on another page", async () => {
    const { http, router } = await setup();
    const navigation = router.navigateByUrl('/account');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;

    (await screen.findByRole('link', { name: 'My profile' })).click();
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    (await vi.waitFor(() => http.expectOne('/api/v1/users/ada'))).flush({
      id: 'u-1',
      username: 'ada',
      displayName: 'Ada L.',
      followedByMe: false,
      followerCount: 0,
      followingCount: 0,
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Ada L.' })).toBeTruthy();
    expect(router.url).toBe('/u/ada');
  });

  it('shows a profile opened by its address, such as one pasted into a new tab', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/u/sara.k');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;
    (await vi.waitFor(() => http.expectOne('/api/v1/users/sara.k'))).flush({
      id: 'u-2',
      username: 'sara.k',
      displayName: 'Sara K.',
      followedByMe: false,
      followerCount: 0,
      followingCount: 0,
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Sara K.' })).toBeTruthy();
  });

  it('starts the login and shows no profile when the visitor is signed out', async () => {
    const { http, router, login } = await setup();

    const navigation = router.navigateByUrl('/u/sara.k');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await navigation;

    expect(login.start).toHaveBeenCalledOnce();
    http.expectNone('/api/v1/users/sara.k');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('starts the login for a signed-out visitor to the edit page', async () => {
    const { http, router, login } = await setup();

    const navigation = router.navigateByUrl('/profile/edit');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await navigation;

    expect(login.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('opens the edit page for a signed-in user', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/profile/edit');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;

    expect(await screen.findByRole('heading', { level: 1, name: 'Edit profile' })).toBeTruthy();
    expect(router.url).toBe('/profile/edit');
  });

  it("replaces another user's profile with the error when the session check fails", async () => {
    const { http, router } = await setup();
    const first = router.navigateByUrl('/u/sara.k');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await first;
    (await vi.waitFor(() => http.expectOne('/api/v1/users/sara.k'))).flush({
      id: 'u-2',
      username: 'sara.k',
      displayName: 'Sara K.',
      followedByMe: false,
      followerCount: 0,
      followingCount: 0,
    });
    await screen.findByRole('heading', { level: 1, name: 'Sara K.' });

    const second = router.navigateByUrl('/u/ali');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await second;

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sara K.' })).toBeNull();

    screen.getByRole('button', { name: 'Try again' }).click();
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    (await vi.waitFor(() => http.expectOne('/api/v1/users/ali'))).flush({
      id: 'u-3',
      username: 'ali',
      displayName: 'Ali B.',
      followedByMe: false,
      followerCount: 0,
      followingCount: 0,
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Ali B.' })).toBeTruthy();
    expect(router.url).toBe('/u/ali');
  });

  it('stays in the app when the error address names another site', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/session-unavailable?returnUrl=//evil.example');
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;

    expect(await screen.findByRole('heading', { level: 1, name: /ada/ })).toBeTruthy();
    expect(router.url).toBe('/');
  });

  it.each([
    { list: 'followers', title: 'Followers' },
    { list: 'following', title: 'Following' },
  ])('shows the $list list at its address, under its tab title', async ({ list, title }) => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl(`/u/sara.k/${list}`);
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(user);
    await navigation;
    (await vi.waitFor(() => http.expectOne(`/api/v1/users/sara.k/${list}?limit=20`))).flush({
      items: [{ id: 'u-3', username: 'ali' }],
    });

    expect(await screen.findByRole('link', { name: /ali/ })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(document.title).toBe(`${title} · Pixora`);
  });

  it.each(['followers', 'following'])(
    'starts the login and asks for no %s list when the visitor is signed out',
    async (list) => {
      const { http, router, login } = await setup();

      const navigation = router.navigateByUrl(`/u/sara.k/${list}`);
      (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush(problem, {
        status: 401,
        statusText: 'Unauthorized',
      });
      await navigation;

      expect(login.start).toHaveBeenCalledOnce();
      http.verify();
      expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    },
  );
});
