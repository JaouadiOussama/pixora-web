import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { ApplicationInitStatus, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { App } from '../../app';
import { provideApi } from '../provide-api';
import { Auth } from './auth';
import { authGuard } from './auth-guard';
import { LoginRedirect } from './login-redirect';
import { PageReload } from './page-reload';
import { PageRestore } from './page-restore';
import { provideAuth } from './provide-auth';
import { sessionUnavailableRoute } from './session-unavailable';

const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
const otherUser = { id: 'u-2', username: 'bob', email: 'bob@example.com' };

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
        provideRouter([]),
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

// Like the profile page, it shows its content without asking `Auth` who is signed in.
@Component({
  template: `<h1>Your private photos</h1>
    <label>Note <input /></label>`,
})
class Private {}

@Component({ template: `<h1>Share your photos</h1>` })
class Public {}

describe('a restored page on screen', () => {
  const unauthorized = { status: 401, statusText: 'Unauthorized' };
  const unavailable = { status: 503, statusText: 'Service Unavailable' };
  const privateContent = () => screen.queryByRole('heading', { name: 'Your private photos' });
  const note = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Note' });

  const header = () => screen.queryByRole('banner');

  async function start() {
    const login = { start: vi.fn() };
    const reload = { start: vi.fn() };
    const view = await render(App, {
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'private', component: Private, canActivate: [authGuard] },
          { path: 'welcome', component: Public },
          {
            path: 'broken',
            canActivate: [authGuard],
            loadComponent: () => Promise.reject(new Error('the page code did not load')),
          },
          sessionUnavailableRoute,
        ]),
        { provide: LoginRedirect, useValue: login },
        { provide: PageReload, useValue: reload },
      ],
    });
    const injector = view.fixture.debugElement.injector;
    const http = injector.get(HttpTestingController);
    injector.get(PageRestore).watch();
    // Lets an answered check act and the screen follow.
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      await view.fixture.whenStable();
    };
    return {
      login,
      reload,
      http,
      settle,
      auth: injector.get(Auth),
      location: injector.get(Location),
      router: injector.get(Router),
    };
  }

  async function open(path: string) {
    const view = await start();
    const navigation = view.router.navigateByUrl(path);
    if (path === '/private') {
      (await nextMeRequest(view.http)).flush(user);
    }
    await navigation;
    await screen.findByRole('heading');
    return view;
  }

  async function restore(path: string) {
    const view = await open(path);
    pageshow(true);
    return { ...view, check: await nextMeRequest(view.http) };
  }

  it('hides the page content while the restored page is checked', async () => {
    await restore('/private');

    await vi.waitFor(() => {
      expect(privateContent()).toBeNull();
    });
  });

  it('shows the page again, as it was, when the session is still there', async () => {
    const { http } = await open('/private');
    fireEvent.input(note(), { target: { value: 'half written' } });
    pageshow(true);
    const check = await nextMeRequest(http);
    await vi.waitFor(() => {
      expect(privateContent()).toBeNull();
    });

    check.flush(user);

    expect(await screen.findByRole('heading', { name: 'Your private photos' })).toBeTruthy();
    expect(note().value).toBe('half written');
  });

  it('starts login and keeps the content hidden when the check answers 401', async () => {
    const { check, login } = await restore('/private');

    check.flush({}, unauthorized);

    await vi.waitFor(() => {
      expect(login.start).toHaveBeenCalledOnce();
    });
    await new Promise((resolve) => setTimeout(resolve));
    expect(privateContent()).toBeNull();
  });

  it('shows a restored public page signed out, without starting the login, when the check answers 401', async () => {
    const { auth, http, login, settle } = await open('/welcome');
    const loading = auth.load();
    (await nextMeRequest(http)).flush(user);
    await loading;
    await settle();
    expect(header()).toBeTruthy();

    pageshow(true);
    (await nextMeRequest(http)).flush({}, unauthorized);
    await settle();

    expect(screen.getByRole('heading', { name: 'Share your photos' })).toBeTruthy();
    expect(header()).toBeNull();
    expect(login.start).not.toHaveBeenCalled();
  });

  // A signed-out visitor opened a private address: the guard refused it, so no page is there.
  async function restoreWithNoRoute() {
    const view = await start();
    const navigation = view.router.navigateByUrl('/private');
    (await nextMeRequest(view.http)).flush({}, unauthorized);
    await navigation;
    view.login.start.mockClear();
    const address = view.location.path();

    pageshow(true);
    return { ...view, address, check: await nextMeRequest(view.http) };
  }

  it('starts login when a restored page has no active route and the check answers 401', async () => {
    const { check, login, settle } = await restoreWithNoRoute();

    check.flush({}, unauthorized);
    await settle();

    expect(login.start).toHaveBeenCalledOnce();
  });

  it('reloads when a restored page has no active route and the check answers 200', async () => {
    const { check, reload, settle } = await restoreWithNoRoute();

    check.flush(user);
    await settle();

    expect(reload.start).toHaveBeenCalledOnce();
    expect(header()).toBeNull();
  });

  it('reloads a restored page whose code failed to load, even for the same user', async () => {
    const { http, reload, router, settle } = await start();
    const navigation = router.navigateByUrl('/broken');
    (await nextMeRequest(http)).flush(user);
    await expect(navigation).rejects.toThrow('did not load');

    pageshow(true);
    (await nextMeRequest(http)).flush(user);
    await settle();

    expect(reload.start).toHaveBeenCalledOnce();
  });

  it('shows the error with Try again, at the same address, when a restored page has no active route and the check fails', async () => {
    const { address, check, location, login } = await restoreWithNoRoute();

    check.flush({}, unavailable);

    expect((await screen.findByRole('alert')).textContent).toContain('could not check');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(location.path()).toBe(address);
    expect(login.start).not.toHaveBeenCalled();
  });

  it('starts login when the check of a restored session error page answers 401', async () => {
    const { check, http, login, settle } = await restore('/private');
    check.flush({}, unavailable);
    await screen.findByRole('alert');

    pageshow(true);
    (await nextMeRequest(http)).flush({}, unauthorized);
    await settle();

    expect(login.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows an error with Try again and removes the private content when the check fails', async () => {
    const { check, login, location } = await restore('/private');

    check.flush({}, unavailable);

    expect((await screen.findByRole('alert')).textContent).toContain('could not check');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('Your private photos')).toBeNull();
    expect(location.path()).toBe('/private');
    expect(login.start).not.toHaveBeenCalled();
  });

  it('checks again and reopens the page on Try again', async () => {
    const { check, http, location } = await restore('/private');
    check.flush({}, unavailable);
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    (await nextMeRequest(http)).flush(user);

    expect(await screen.findByRole('heading', { name: 'Your private photos' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location.path()).toBe('/private');
  });

  it('leaves a public page as it is when the check fails', async () => {
    const { check, location } = await restore('/welcome');

    check.flush({}, unavailable);

    expect(await screen.findByRole('heading', { name: 'Share your photos' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location.path()).toBe('/welcome');
  });

  it('reloads, with everything still hidden, when someone else is signed in', async () => {
    const { check, reload, settle } = await restore('/private');

    check.flush(otherUser);
    await settle();

    expect(reload.start).toHaveBeenCalledOnce();
    expect(privateContent()).toBeNull();
    expect(header()).toBeNull();
  });

  it('reloads when someone else signed in after a restore that answered 401', async () => {
    const { check, http, reload, settle } = await restore('/private');
    check.flush({}, unauthorized);
    await settle();

    pageshow(true);
    (await nextMeRequest(http)).flush(otherUser);
    await settle();

    expect(reload.start).toHaveBeenCalledOnce();
    expect(privateContent()).toBeNull();
  });

  it('shows the page to the same user after a restore that answered 401', async () => {
    const { check, http, reload, settle } = await restore('/private');
    check.flush({}, unauthorized);
    await settle();

    pageshow(true);
    (await nextMeRequest(http)).flush(user);
    await settle();

    expect(privateContent()).toBeTruthy();
    expect(header()).toBeTruthy();
    expect(reload.start).not.toHaveBeenCalled();
  });

  it('reloads when it is no longer known who the page was showing', async () => {
    const { auth, http, reload, settle } = await open('/private');
    // As after a 401 from another API call.
    auth.clear();

    pageshow(true);
    (await nextMeRequest(http)).flush(otherUser);
    await settle();

    expect(reload.start).toHaveBeenCalledOnce();
    expect(privateContent()).toBeNull();
  });

  async function restoreTwice() {
    const view = await restore('/private');
    pageshow(true);
    return { ...view, newerCheck: await nextMeRequest(view.http) };
  }

  it('keeps everything hidden when an older check answers 200 before the newer one answers 401', async () => {
    const { check, newerCheck, login, settle } = await restoreTwice();

    check.flush(user);
    await settle();
    expect(privateContent()).toBeNull();
    expect(header()).toBeNull();

    newerCheck.flush({}, unauthorized);
    await settle();
    expect(privateContent()).toBeNull();
    expect(header()).toBeNull();
    expect(login.start).toHaveBeenCalledOnce();
  });

  it('keeps everything hidden when an older check answers 200 after a newer 401', async () => {
    const { check, newerCheck, settle } = await restoreTwice();

    newerCheck.flush({}, unauthorized);
    await settle();
    check.flush(user);
    await settle();

    expect(privateContent()).toBeNull();
    expect(header()).toBeNull();
  });
});
