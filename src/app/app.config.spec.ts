import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { screen } from '@testing-library/angular';
import { App } from './app';
import { appConfig } from './app.config';
import { LoginRedirect } from './core/auth/login-redirect';

const ada = { id: 'u-1', username: 'ada', email: 'ada@example.com' };

/**
 * Starts the app at this address in the order a browser does: the app's own providers and their
 * startup work, then the first navigation, read from the address by the real `Location`.
 * `router.navigateByUrl` would skip that.
 */
async function openAddress(path: string) {
  window.history.replaceState(null, '', path);
  TestBed.configureTestingModule({
    providers: [
      ...appConfig.providers,
      // TestBed fakes the browser's address; the app must read the real one.
      { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      provideHttpClientTesting(),
      { provide: LoginRedirect, useValue: { start: vi.fn(), startSignUp: vi.fn() } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  await answer(http, '/api/v1/me', ada);
  await TestBed.inject(ApplicationInitStatus).donePromise;
  TestBed.createComponent(App).autoDetectChanges();
  TestBed.inject(Router).initialNavigation();
  return { http };
}

async function answer(http: HttpTestingController, url: string, body: object) {
  (await vi.waitFor(() => http.expectOne(url))).flush(body);
}

async function showsProfile(http: HttpTestingController, username: string, displayName: string) {
  await answer(http, '/api/v1/me', ada);
  await answer(http, `/api/v1/users/${username}`, {
    id: 'u-2',
    username,
    displayName,
    followedByMe: false,
    followerCount: 0,
    followingCount: 0,
  });
  expect(await screen.findByRole('heading', { level: 1, name: displayName })).toBeTruthy();
}

describe('appConfig: opening the app by its address', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('shows the profile of the user index.html and keeps the address', async () => {
    const { http } = await openAddress('/u/index.html');

    await showsProfile(http, 'index.html', 'Indy');

    expect(window.location.pathname).toBe('/u/index.html');
  });

  it('shows that profile again after going to another page and pressing Back', async () => {
    const { http } = await openAddress('/u/index.html');
    await showsProfile(http, 'index.html', 'Indy');
    screen.getByRole('link', { name: 'My account' }).click();
    await answer(http, '/api/v1/me', ada);
    await screen.findByRole('heading', { level: 1, name: 'My account' });

    window.history.back();

    await showsProfile(http, 'index.html', 'Indy');
    expect(window.location.pathname).toBe('/u/index.html');
  });

  it('opens a profile whose username has a dot', async () => {
    const { http } = await openAddress('/u/sara.k');

    await showsProfile(http, 'sara.k', 'Sara K.');

    expect(window.location.pathname).toBe('/u/sara.k');
  });

  it('opens the start page for /index.html', async () => {
    const { http } = await openAddress('/index.html');

    await answer(http, '/api/v1/me', ada);

    expect(await screen.findByRole('heading', { level: 1, name: /ada/ })).toBeTruthy();
  });
});
