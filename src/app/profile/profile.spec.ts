import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import type { UserProfile } from '../api';
import { Auth } from '../core/auth/auth';
import { provideApi } from '../core/provide-api';
import { Profile } from './profile';

const sara: UserProfile = {
  id: 'u-2',
  username: 'sara.k',
  displayName: 'Sara K.',
  bio: 'Street photography.',
  followedByMe: false,
  followerCount: 0,
  followingCount: 0,
};
const tom: UserProfile = {
  id: 'u-3',
  username: 'tom_87',
  followedByMe: false,
  followerCount: 0,
  followingCount: 0,
};
const problem = { title: 'Not Found', status: 404, code: 'PROFILE_NOT_FOUND' };

async function setup(path: string) {
  const view = await render('<router-outlet />', {
    imports: [RouterOutlet],
    providers: [
      provideApi(),
      provideHttpClientTesting(),
      provideRouter([{ path: 'u/:username', component: Profile }]),
    ],
  });
  const injector = view.fixture.debugElement.injector;
  const router = injector.get(Router);
  await router.navigateByUrl(path);
  return { http: injector.get(HttpTestingController), router, view };
}

/** The profile page of `sara`, seen by the signed-in user with this id. */
async function seenBy(id: string, profile: object = sara) {
  const page = await setup('/u/sara.k');
  const signedIn = page.view.fixture.debugElement.injector.get(Auth).load();
  (await request(page.http, '/api/v1/me')).flush({ id, username: 'x', email: 'x@example.com' });
  await signedIn;
  (await request(page.http, '/api/v1/users/sara.k')).flush(profile);
  await screen.findByRole('heading', { level: 1, name: 'Sara K.' });
  return page;
}

/** The request is sent a tick after navigation, once the resource's loader has run. */
function request(http: HttpTestingController, url: string) {
  return vi.waitFor(() => http.expectOne(url));
}

describe('Profile', () => {
  it('shows a loading state until the profile arrives', async () => {
    const { http } = await setup('/u/sara.k');

    expect(await screen.findByText('Loading profile…')).toBeTruthy();
    (await request(http, '/api/v1/users/sara.k')).flush(sara);
  });

  it("shows another user's photo", async () => {
    const photo = { url: '/media/sara/400.jpg', smallUrl: '/media/sara/128.jpg' };
    await seenBy('u-9', { ...sara, photo });

    const shown = screen.getByRole('img', { name: 'Profile photo of sara.k' });
    expect(shown.getAttribute('src')).toBe(photo.url);
  });

  it('shows the photo, display name, username and bio', async () => {
    const { http } = await setup('/u/sara.k');

    (await request(http, '/api/v1/users/sara.k')).flush(sara);

    expect(await screen.findByRole('heading', { level: 1, name: 'Sara K.' })).toBeTruthy();
    expect(screen.getByText('sara.k')).toBeTruthy();
    expect(screen.getByText('Street photography.')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profile photo of sara.k' })).toBeTruthy();
  });

  it('shows only the username and the default photo when there is no display name or bio', async () => {
    const { http } = await setup('/u/tom_87');

    (await request(http, '/api/v1/users/tom_87')).flush(tom);

    expect(await screen.findByRole('heading', { level: 1, name: 'tom_87' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profile photo of tom_87' })).toBeTruthy();
    // Nothing but the username, the counts and the button.
    expect(screen.getByRole('article').textContent.trim()).toMatch(
      /^tom_87\s*0 followers 0 following\s*Follow$/,
    );
  });

  it('shows the username the API returns when the address has other capitals', async () => {
    const { http } = await setup('/u/Sara.K');

    (await request(http, '/api/v1/users/Sara.K')).flush(sara);

    expect(await screen.findByText('sara.k')).toBeTruthy();
    expect(screen.queryByText('Sara.K')).toBeNull();
  });

  it('says the profile does not exist, with a link to the start page, on a 404', async () => {
    const { http } = await setup('/u/nobody');

    (await request(http, '/api/v1/users/nobody')).flush(problem, {
      status: 404,
      statusText: 'Not Found',
    });

    expect(await screen.findByText("This profile doesn't exist.")).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/');
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('offers a retry when the profile cannot be loaded', async () => {
    const { http } = await setup('/u/sara.k');

    (await request(http, '/api/v1/users/sara.k')).flush(
      { ...problem, status: 503 },
      { status: 503, statusText: 'Service Unavailable' },
    );
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('alert').textContent).toContain('The profile could not be loaded.');

    retry.click();
    (await request(http, '/api/v1/users/sara.k')).flush(sara);

    expect(await screen.findByRole('heading', { level: 1, name: 'Sara K.' })).toBeTruthy();
  });

  it('loads the new profile when only the username in the address changes', async () => {
    const { http, router } = await setup('/u/sara.k');
    (await request(http, '/api/v1/users/sara.k')).flush(sara);
    await screen.findByRole('heading', { level: 1, name: 'Sara K.' });

    await router.navigateByUrl('/u/tom_87');
    (await request(http, '/api/v1/users/tom_87')).flush(tom);

    expect(await screen.findByRole('heading', { level: 1, name: 'tom_87' })).toBeTruthy();
    expect(screen.queryByText('Sara K.')).toBeNull();
  });

  it('shows no post count and no list of posts', async () => {
    const { http } = await setup('/u/sara.k');

    (await request(http, '/api/v1/users/sara.k')).flush(sara);
    await screen.findByRole('heading', { level: 1, name: 'Sara K.' });

    expect(screen.queryByText(/posts?/i)).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('offers Edit profile on your own profile', async () => {
    await seenBy(sara.id);

    const edit = screen.getByRole('link', { name: 'Edit profile' });
    expect(edit.getAttribute('href')).toBe('/profile/edit');
  });

  it("offers no way to edit someone else's profile", async () => {
    await seenBy('u-1');

    expect(screen.queryByRole('link', { name: 'Edit profile' })).toBeNull();
  });

  it('shows a bio with markup, a URL and line breaks as plain text', async () => {
    const bio = '<b>hi</b>\nhttps://example.com  and\n\n<script>x</script>';

    await seenBy('u-1', { ...sara, bio });

    const shown = screen.getByText(/example\.com/);
    expect(shown.textContent).toBe(bio);
    expect(shown.children).toHaveLength(0);
    expect(getComputedStyle(shown).whiteSpace).toBe('pre-wrap');
    expect(screen.queryByRole('link', { name: /example\.com/ })).toBeNull();
  });
});
