import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { App } from './app';
import { Auth } from './core/auth/auth';
import { LoginRedirect } from './core/auth/login-redirect';
import { provideApi } from './core/provide-api';
import { Start } from './start/start';

describe('App', () => {
  it('shows the page content inside a main landmark', async () => {
    await render(App, { providers: [provideRouter([])] });

    expect(screen.getByRole('main')).toBeTruthy();
  });

  it('shows no private content once an API call answers 401', async () => {
    const login = { start: vi.fn() };
    await render(App, {
      providers: [
        provideRouter([{ path: '', component: Start }]),
        provideApi(),
        provideHttpClientTesting(),
        { provide: LoginRedirect, useValue: login },
      ],
      routes: [],
    });
    const http = TestBed.inject(HttpTestingController);
    const loading = TestBed.inject(Auth).load();
    (await vi.waitFor(() => http.expectOne('/api/v1/me'))).flush({
      id: 'u-1',
      username: 'ada',
      email: 'ada@example.com',
    });
    await loading;
    expect(await screen.findByRole('heading', { name: 'Welcome, ada' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();

    // Another tab logged out: the next call that needs an account answers 401.
    TestBed.inject(HttpClient)
      .get('/api/v1/posts')
      .subscribe({ error: () => undefined });
    http.expectOne('/api/v1/posts').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(login.start).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Welcome/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
      expect(screen.queryByText('ada')).toBeNull();
    });
  });
});
