import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { provideApi } from '../provide-api';
import { authGuard } from './auth-guard';
import { LoginRedirect } from './login-redirect';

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
      provideRouter([{ path: 'private', component: Private, canActivate: [authGuard] }]),
      { provide: LoginRedirect, useValue: login },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  return { login, http: injector.get(HttpTestingController), router: injector.get(Router) };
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

  it('renders nothing and does not start login when /api/v1/me is unavailable', async () => {
    const { login } = await visitAnsweredWith(problem, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(login.start).not.toHaveBeenCalled();
  });

  it('does not ask /api/v1/me again once the user is known', async () => {
    const { http, router } = await visitAnsweredWith(user);
    await router.navigateByUrl('/');

    await router.navigateByUrl('/private');

    http.expectNone('/api/v1/me');
    expect(await screen.findByText('Your private photos')).toBeTruthy();
  });
});
