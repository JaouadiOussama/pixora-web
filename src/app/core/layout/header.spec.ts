import { signal } from '@angular/core';
import { provideHttpClient, withXsrfConfiguration } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Auth } from '../auth/auth';
import { Header } from './header';

async function renderHeader(user: { username: string } | null) {
  await render(Header, {
    providers: [
      provideRouter([]),
      provideHttpClient(withXsrfConfiguration({ cookieName: 'XSRF-TOKEN' })),
      { provide: Auth, useValue: { user: signal(user), signedIn: signal(user !== null) } },
    ],
  });
}

describe('Header', () => {
  it('shows the username of the signed-in user', async () => {
    await renderHeader({ username: 'ada' });

    expect(screen.getByRole('banner').textContent).toContain('ada');
    expect(screen.getByRole('link', { name: 'Pixora' })).toBeTruthy();
  });

  it('links to the account page for a signed-in user', async () => {
    await renderHeader({ username: 'ada' });

    expect(screen.getByRole('link', { name: 'My account' }).getAttribute('href')).toBe('/account');
  });

  it('links to the profile of the signed-in user', async () => {
    await renderHeader({ username: 'ada' });

    expect(screen.getByRole('link', { name: 'My profile' }).getAttribute('href')).toBe('/u/ada');
  });

  it('renders nothing when nobody is signed in', async () => {
    await renderHeader(null);

    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('link', { name: 'My account' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'My profile' })).toBeNull();
  });

  it('shows a Log out button to a signed-in user', async () => {
    await renderHeader({ username: 'ada' });

    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
  });

  it('shows no Log out button when nobody is signed in', async () => {
    await renderHeader(null);

    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });

  describe('choosing Log out', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      document.cookie = 'XSRF-TOKEN=; max-age=0';
    });

    it('submits a POST to /logout with the _csrf field', async () => {
      document.cookie = 'XSRF-TOKEN=csrf-123';
      // jsdom does not navigate: the spy keeps the form that would have been submitted.
      const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockReturnValue();
      await renderHeader({ username: 'ada' });

      fireEvent.click(screen.getByRole('button', { name: 'Log out' }));

      expect(submit).toHaveBeenCalledOnce();
      const form = submit.mock.contexts[0] as HTMLFormElement;
      expect(form.method).toBe('post');
      expect(form.getAttribute('action')).toBe('/logout');
      expect(form.querySelector<HTMLInputElement>('input[name="_csrf"]')?.value).toBe('csrf-123');
    });
  });
});
