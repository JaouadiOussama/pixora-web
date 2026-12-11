import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideApi } from '../provide-api';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';
import { provideAuth } from './provide-auth';

const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };

const nextMeRequest = (http: HttpTestingController) =>
  vi.waitFor(() => http.expectOne('/api/v1/me'));

function pageshow(persisted: boolean) {
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
}

describe('page restore from the back-forward cache', () => {
  let http: HttpTestingController;
  let auth: Auth;
  const login = { start: vi.fn() };

  beforeEach(async () => {
    login.start.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        provideAuth(),
        { provide: LoginRedirect, useValue: login },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);

    const started = TestBed.inject(ApplicationInitStatus).donePromise;
    (await nextMeRequest(http)).flush(user);
    await started;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('hides the private content and starts login when /api/v1/me answers 401', async () => {
    pageshow(true);

    expect(auth.user()).toBeNull();
    (await nextMeRequest(http)).flush(
      { status: 401, code: 'UNAUTHORIZED' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await vi.waitFor(() => {
      expect(login.start).toHaveBeenCalledOnce();
    });
    expect(auth.user()).toBeNull();
  });

  it('shows the user again when the session is still there', async () => {
    pageshow(true);

    (await nextMeRequest(http)).flush(user);
    await vi.waitFor(() => {
      expect(auth.user()).toEqual(user);
    });
    expect(login.start).not.toHaveBeenCalled();
  });

  it('does nothing for a pageshow that is not a restore', () => {
    pageshow(false);

    http.expectNone('/api/v1/me');
    expect(auth.user()).toEqual(user);
  });
});
