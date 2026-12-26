import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import type { UserProfile } from '../api';
import { Auth } from '../core/auth/auth';
import { LoginRedirect } from '../core/auth/login-redirect';
import { provideApi } from '../core/provide-api';
import { Profile } from './profile';

const sara: UserProfile = {
  id: 'u-2',
  username: 'sara.k',
  followedByMe: false,
  followerCount: 0,
  followingCount: 0,
};
const tom: UserProfile = { ...sara, id: 'u-3', username: 'tom_87' };

const actions = [
  { action: 'follow', method: 'PUT', before: 'Follow', after: 'Unfollow', followedByMe: false },
  { action: 'unfollow', method: 'DELETE', before: 'Unfollow', after: 'Follow', followedByMe: true },
];

/** A request is sent a few ticks after what caused it. */
function request(http: HttpTestingController, url: string) {
  return vi.waitFor(() => http.expectOne(url));
}

/** The page of `profile`, seen by the signed-in user with the id `viewer`. */
async function open(profile: UserProfile = sara, viewer = 'u-1') {
  const login = { start: vi.fn() };
  const view = await render('<router-outlet />', {
    imports: [RouterOutlet],
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([{ path: 'u/:username', component: Profile }]),
      { provide: LoginRedirect, useValue: login },
    ],
  });
  const injector = view.fixture.debugElement.injector;
  const http = injector.get(HttpTestingController);
  const router = injector.get(Router);
  const signedIn = injector.get(Auth).load();
  (await request(http, '/api/v1/me')).flush({ id: viewer, username: 'x', email: 'x@example.com' });
  await signedIn;
  await router.navigateByUrl(`/u/${profile.username}`);
  (await request(http, `/api/v1/users/${profile.username}`)).flush(profile);
  await screen.findByRole('heading', { level: 1, name: profile.username });
  return { http, router, login, view };
}

const button = (name: string) => screen.getByRole('button', { name });

async function sent(http: HttpTestingController, method: string, id = sara.id) {
  const call = await request(http, `/api/v1/me/following/${id}`);
  expect(call.request.method).toBe(method);
  return call;
}

type Call = Awaited<ReturnType<typeof sent>>;

const succeed = (call: Call) => {
  call.flush(null, { status: 204, statusText: 'No Content' });
};
/** Lets the button act on an answer: the generated call resolves a few ticks after it. */
const settle = () => new Promise((resolve) => setTimeout(resolve));
const unavailable = (call: Call) => {
  call.flush(
    { status: 503, code: 'SERVICE_UNAVAILABLE' },
    { status: 503, statusText: 'Service Unavailable' },
  );
};
const disconnect = (call: Call) => {
  call.error(new ProgressEvent('error'));
};

describe('Follow button', () => {
  it('follows by id, says Unfollow at once and shows no error on a 204', async () => {
    const { http, view } = await open();

    fireEvent.click(button('Follow'));

    expect(await screen.findByRole('button', { name: 'Unfollow' })).toBeTruthy();
    succeed(await sent(http, 'PUT'));
    await settle();
    await view.fixture.whenStable();
    expect(button('Unfollow')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('unfollows by id with no question, says Follow at once and shows no error on a 204', async () => {
    const { http, view } = await open({ ...sara, followedByMe: true });

    fireEvent.click(button('Unfollow'));

    expect(await screen.findByRole('button', { name: 'Follow' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    succeed(await sent(http, 'DELETE'));
    await settle();
    await view.fixture.whenStable();
    expect(button('Follow')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has no Follow or Unfollow button on your own profile', async () => {
    await open(sara, sara.id);

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: 'Edit profile' })).toBeTruthy();
  });

  describe.each(actions)('$action', ({ action, method, before, after, followedByMe }) => {
    const message = `Could not ${action} sara.k. Try again.`;

    it.each([
      { failure: 'a network error', fail: disconnect },
      { failure: 'a 503', fail: unavailable },
    ])('goes back and names the user after $failure', async ({ fail }) => {
      const { http } = await open({ ...sara, followedByMe });

      fireEvent.click(button(before));
      fail(await sent(http, method));

      expect((await screen.findByRole('alert')).textContent).toBe(message);
      expect(button(before)).toBeTruthy();
    });

    it('clears the message on the next attempt', async () => {
      const { http, view } = await open({ ...sara, followedByMe });
      fireEvent.click(button(before));
      unavailable(await sent(http, method));
      await screen.findByRole('alert');

      fireEvent.click(button(before));
      await view.fixture.whenStable();

      expect(screen.queryByRole('alert')).toBeNull();
      expect(button(after)).toBeTruthy();
      succeed(await sent(http, method));
    });

    it('starts the login, goes back and shows no error on a 401', async () => {
      const { http, login, view } = await open({ ...sara, followedByMe });

      fireEvent.click(button(before));
      (await sent(http, method)).flush(
        { status: 401, code: 'UNAUTHENTICATED' },
        { status: 401, statusText: 'Unauthorized' },
      );
      await settle();
      await view.fixture.whenStable();

      expect(login.start).toHaveBeenCalledOnce();
      expect(button(before)).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('sends nothing on a second click while a call is running', async () => {
    const { http, view } = await open();

    fireEvent.click(button('Follow'));
    const call = await sent(http, 'PUT');
    fireEvent.click(button('Unfollow'));
    await view.fixture.whenStable();

    http.expectNone(`/api/v1/me/following/${sara.id}`);
    expect(button('Unfollow')).toBeTruthy();
    succeed(call);
    await settle();

    fireEvent.click(button('Unfollow'));
    succeed(await sent(http, 'DELETE'));
  });

  it('works with the keyboard and keeps the focus', async () => {
    const { http, view } = await open();
    const follow = button('Follow');
    follow.focus();

    // A native button turns Enter and Space into a click; jsdom doesn't, so `click()` stands in.
    expect(follow.tagName).toBe('BUTTON');
    follow.click();
    await view.fixture.whenStable();

    expect(document.activeElement).toBe(button('Unfollow'));
    expect(button('Unfollow').hasAttribute('disabled')).toBe(false);
    unavailable(await sent(http, 'PUT'));
    await screen.findByRole('alert');
    expect(document.activeElement).toBe(button('Follow'));
  });

  it.each([
    { answer: 'success', finish: succeed },
    { answer: 'failure', finish: unavailable },
  ])('ignores a late $answer after the address changes profile', async ({ finish }) => {
    const { http, router, view } = await open();
    fireEvent.click(button('Follow'));
    const call = await sent(http, 'PUT');

    await router.navigateByUrl('/u/tom_87');
    (await request(http, '/api/v1/users/tom_87')).flush(tom);
    await screen.findByRole('heading', { level: 1, name: 'tom_87' });
    finish(call);
    await settle();
    await view.fixture.whenStable();

    expect(button('Follow')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(button('Follow'));
    succeed(await sent(http, 'PUT', tom.id));
  });
});
