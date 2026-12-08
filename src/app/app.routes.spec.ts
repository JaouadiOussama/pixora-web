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
});
