import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { provideApi } from '../core/provide-api';
import { Profile } from './profile';

const sara = { id: 'u-2', username: 'sara.k', displayName: 'Sara K.', bio: 'Street photography.' };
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

    (await request(http, '/api/v1/users/tom_87')).flush({ id: 'u-3', username: 'tom_87' });

    expect(await screen.findByRole('heading', { level: 1, name: 'tom_87' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profile photo of tom_87' })).toBeTruthy();
    expect(screen.getAllByText('tom_87')).toHaveLength(1);
    expect(screen.queryByText(/bio|about|no name/i)).toBeNull();
    expect(screen.getByRole('article').querySelectorAll('p')).toHaveLength(0);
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
    (await request(http, '/api/v1/users/tom_87')).flush({ id: 'u-3', username: 'tom_87' });

    expect(await screen.findByRole('heading', { level: 1, name: 'tom_87' })).toBeTruthy();
    expect(screen.queryByText('Sara K.')).toBeNull();
  });

  it('shows no counts, posts or Follow button', async () => {
    const { http } = await setup('/u/sara.k');

    (await request(http, '/api/v1/users/sara.k')).flush(sara);
    await screen.findByRole('heading', { level: 1, name: 'Sara K.' });

    expect(screen.queryByText(/posts|followers|following/i)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
