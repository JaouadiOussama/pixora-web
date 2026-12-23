import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideApi } from '../provide-api';
import { Auth } from './auth';
import { authGuard } from './auth-guard';
import { LoginRedirect } from './login-redirect';
import { sessionUnavailableRoute } from './session-unavailable';

@Component({ template: `<p>Your private photos</p>` })
class Private {}

@Component({ imports: [RouterOutlet], template: `<router-outlet />` })
class Host {}

const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
const problem = { title: 'Unauthorized', status: 401, code: 'UNAUTHORIZED' };

// The generated client sends its request after an await, so wait for it to show up.
const nextMeRequest = (http: HttpTestingController) =>
  vi.waitFor(() => http.expectOne('/api/v1/me'));

async function setup() {
  const login = { start: vi.fn() };
  const view = await render(Host, {
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([
        { path: 'private', component: Private, canActivate: [authGuard] },
        sessionUnavailableRoute,
      ]),
      { provide: LoginRedirect, useValue: login },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  return {
    login,
    auth: injector.get(Auth),
    http: injector.get(HttpTestingController),
    router: injector.get(Router),
    location: injector.get(Location),
  };
}

describe('authGuard', () => {
  async function visitAnsweredWith(body: object, init?: { status: number; statusText: string }) {
    const view = await setup();
    const navigation = view.router.navigateByUrl('/private');
    (await nextMeRequest(view.http)).flush(body, init);
    await navigation;
    return view;
  }

  it('starts login and renders nothing when /api/v1/me answers 401', async () => {
    const { login } = await visitAnsweredWith(problem, { status: 401, statusText: 'Unauthorized' });

    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(login.start).toHaveBeenCalledOnce();
  });

  it('renders the page when the user is known', async () => {
    const { login } = await visitAnsweredWith(user);

    expect(await screen.findByText('Your private photos')).toBeTruthy();
    expect(login.start).not.toHaveBeenCalled();
  });

  it('waits for /api/v1/me before rendering', async () => {
    const { http, router } = await setup();

    const navigation = router.navigateByUrl('/private');
    const request = await nextMeRequest(http);
    expect(screen.queryByText('Your private photos')).toBeNull();

    request.flush(user);
    await navigation;
    expect(await screen.findByText('Your private photos')).toBeTruthy();
  });

  const unavailable = { status: 503, statusText: 'Service Unavailable' };
  const tryAgain = () => screen.getByRole('button', { name: 'Try again' });

  it('shows an error with Try again and keeps the address when /api/v1/me is unavailable', async () => {
    const { login, location } = await visitAnsweredWith(problem, unavailable);

    expect((await screen.findByRole('alert')).textContent).toContain('could not check');
    expect(tryAgain()).toBeTruthy();
    expect(location.path()).toBe('/private');
    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(login.start).not.toHaveBeenCalled();
  });

  it('opens the page when Try again succeeds', async () => {
    const { http, location } = await visitAnsweredWith(problem, unavailable);
    await screen.findByRole('alert');

    fireEvent.click(tryAgain());
    const request = await nextMeRequest(http);
    expect((await screen.findByRole('status')).textContent).toContain('Trying again');
    request.flush(user);

    expect(await screen.findByText('Your private photos')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location.path()).toBe('/private');
  });

  it('shows the error again when Try again fails too', async () => {
    const { http } = await visitAnsweredWith(problem, unavailable);
    await screen.findByRole('alert');

    fireEvent.click(tryAgain());
    (await nextMeRequest(http)).flush(problem, unavailable);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Your private photos')).toBeNull();
  });

  it('keeps loading and sends one request when Try again is clicked twice', async () => {
    const { http } = await visitAnsweredWith(problem, unavailable);
    await screen.findByRole('alert');

    fireEvent.click(tryAgain());
    const request = await nextMeRequest(http);
    fireEvent.click(tryAgain());
    // A second check would send its request within a turn of the event loop.
    await new Promise((resolve) => setTimeout(resolve));

    http.expectNone('/api/v1/me');
    expect(screen.getByRole('status').textContent).toContain('Trying again');
    expect(screen.queryByRole('alert')).toBeNull();
    request.flush(user);
    expect(await screen.findByText('Your private photos')).toBeTruthy();
  });

  it('checks again when Back returns to a page whose check had failed', async () => {
    const { http, router, location } = await visitAnsweredWith(problem, unavailable);
    router.setUpLocationChangeListener();
    await router.navigateByUrl('/');

    location.back();
    (await nextMeRequest(http)).flush(user);

    expect(await screen.findByText('Your private photos')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location.path()).toBe('/private');
  });

  it('checks the page asked for when the error address is opened again, as on a reload', async () => {
    const { http, router, location } = await setup();

    const navigation = router.navigateByUrl('/session-unavailable?returnUrl=%2Fprivate');
    (await nextMeRequest(http)).flush(user);
    await navigation;

    expect(await screen.findByText('Your private photos')).toBeTruthy();
    expect(location.path()).toBe('/private');
  });

  it('starts login when Try again finds the session gone', async () => {
    const { http, login } = await visitAnsweredWith(problem, unavailable);
    await screen.findByRole('alert');

    fireEvent.click(tryAgain());
    (await nextMeRequest(http)).flush(problem, { status: 401, statusText: 'Unauthorized' });

    await vi.waitFor(() => {
      expect(login.start).toHaveBeenCalledOnce();
    });
    expect(screen.queryByText('Your private photos')).toBeNull();
  });

  it('asks /api/v1/me again on every navigation to a guarded page', async () => {
    const { http, router } = await visitAnsweredWith(user);
    await router.navigateByUrl('/');

    const navigation = router.navigateByUrl('/private');
    (await nextMeRequest(http)).flush(user);
    await navigation;

    expect(await screen.findByText('Your private photos')).toBeTruthy();
  });

  it('starts login and shows no private content when the session ended after the user was known', async () => {
    const { http, router, login, auth } = await visitAnsweredWith(user);
    await router.navigateByUrl('/');

    const navigation = router.navigateByUrl('/private');
    (await nextMeRequest(http)).flush(problem, { status: 401, statusText: 'Unauthorized' });
    await navigation;

    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(auth.user()).toBeNull();
    expect(login.start).toHaveBeenCalledOnce();
  });

  it('shows the error in place of the page when the recheck finds /api/v1/me unavailable', async () => {
    const { http, router, login } = await visitAnsweredWith(user);
    await router.navigateByUrl('/');

    const navigation = router.navigateByUrl('/private');
    (await nextMeRequest(http)).flush(problem, unavailable);
    await navigation;

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(login.start).not.toHaveBeenCalled();
  });
});
