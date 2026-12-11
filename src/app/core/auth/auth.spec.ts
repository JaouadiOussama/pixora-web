import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideApi } from '../provide-api';
import { Auth } from './auth';
import { provideAuth } from './provide-auth';

const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
const unauthorized = { status: 401, statusText: 'Unauthorized' };
const unavailable = { status: 503, statusText: 'Service Unavailable' };

// The generated client sends its request after an await, so wait for it to show up.
const nextMeRequest = (http: HttpTestingController) =>
  vi.waitFor(() => http.expectOne('/api/v1/me'));

describe('Auth', () => {
  let http: HttpTestingController;
  let auth: Auth;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApi(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
  });

  afterEach(() => {
    http.verify();
  });

  async function loadAnsweredWith(body: object, init?: { status: number; statusText: string }) {
    const loading = auth.load();
    (await nextMeRequest(http)).flush(body, init);
    await loading;
  }

  it('sets the current user when /api/v1/me answers 200', async () => {
    expect(auth.status()).toBe('unknown');

    await loadAnsweredWith(user);

    expect(auth.user()).toEqual(user);
    expect(auth.status()).toBe('signedIn');
  });

  it('leaves the user unset when /api/v1/me answers 401', async () => {
    await loadAnsweredWith({ status: 401, code: 'UNAUTHORIZED' }, unauthorized);

    expect(auth.user()).toBeNull();
    expect(auth.status()).toBe('anonymous');
  });

  it('keeps the user unknown when /api/v1/me fails with a 503', async () => {
    await loadAnsweredWith({ status: 503, code: 'UNAVAILABLE' }, unavailable);

    expect(auth.user()).toBeNull();
    expect(auth.status()).toBe('unavailable');
  });

  it('forgets the user when a later load answers 401', async () => {
    await loadAnsweredWith(user);

    await loadAnsweredWith({ status: 401, code: 'UNAUTHORIZED' }, unauthorized);

    expect(auth.user()).toBeNull();
    expect(auth.status()).toBe('anonymous');
  });

  it('forgets the user when cleared', async () => {
    await loadAnsweredWith(user);

    auth.clear();

    expect(auth.user()).toBeNull();
    expect(auth.signedIn()).toBe(false);
    expect(auth.status()).toBe('anonymous');
  });
});

describe('provideAuth', () => {
  it('loads the current user before the app starts, without any login step', async () => {
    TestBed.configureTestingModule({
      providers: [provideApi(), provideHttpClientTesting(), provideAuth()],
    });
    const http = TestBed.inject(HttpTestingController);

    const started = TestBed.inject(ApplicationInitStatus).donePromise;
    (await nextMeRequest(http)).flush(user);
    await started;

    expect(TestBed.inject(Auth).user()).toEqual(user);
  });
});
