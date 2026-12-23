import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApi } from '../provide-api';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';

function setup() {
  const calls: string[] = [];
  const login = {
    start: vi.fn(() => {
      calls.push('login');
    }),
  };
  const auth = {
    clear: vi.fn(() => {
      calls.push('clear');
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      { provide: LoginRedirect, useValue: login },
      { provide: Auth, useValue: auth },
    ],
  });
  return {
    login,
    auth,
    calls,
    http: TestBed.inject(HttpClient),
    controller: TestBed.inject(HttpTestingController),
  };
}

describe('unauthorizedInterceptor', () => {
  afterEach(() => {
    document.cookie = 'XSRF-TOKEN=; max-age=0';
  });

  function failWith(url: string, status: number) {
    const { login, auth, calls, http, controller } = setup();
    const failed = vi.fn();
    http.get(url).subscribe({ error: failed });
    controller.expectOne(url).flush({}, { status, statusText: 'Error' });
    return { login, auth, calls, failed };
  }

  it('starts login when any /api call answers 401', () => {
    const { login, failed } = failWith('/api/v1/posts', 401);

    expect(login.start).toHaveBeenCalledOnce();
    expect(failed).toHaveBeenCalledOnce();
  });

  it('clears the current user before starting login, so nothing private stays on screen', () => {
    const { auth, calls } = failWith('/api/v1/posts', 401);

    expect(auth.clear).toHaveBeenCalledOnce();
    expect(calls).toEqual(['clear', 'login']);
  });

  it('lets other errors through without starting login', () => {
    const { login, failed } = failWith('/api/v1/posts', 503);

    expect(login.start).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledOnce();
  });

  it('ignores a 401 from a URL outside /api', () => {
    const { login, auth } = failWith('/elsewhere', 401);

    expect(login.start).not.toHaveBeenCalled();
    expect(auth.clear).not.toHaveBeenCalled();
  });

  it('leaves a 401 from /api/v1/me to the auth state', () => {
    expect(failWith('/api/v1/me', 401).login.start).not.toHaveBeenCalled();
  });

  it('starts login when saving to /api/v1/me answers 401', () => {
    const { login, http, controller } = setup();

    http.patch('/api/v1/me', {}).subscribe({ error: vi.fn() });
    controller.expectOne('/api/v1/me').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(login.start).toHaveBeenCalledOnce();
  });

  it('sends the X-XSRF-TOKEN header on a same-origin POST', () => {
    document.cookie = 'XSRF-TOKEN=csrf-123';
    const { http, controller } = setup();

    http.post('/api/v1/posts', {}).subscribe();

    const request = controller.expectOne('/api/v1/posts');
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-123');
    request.flush({});
  });
});
