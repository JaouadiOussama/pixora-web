import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { Auth } from '../auth/auth';
import { Header } from './header';

async function renderHeader(user: { username: string } | null) {
  await render(Header, {
    providers: [
      provideRouter([]),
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

  it('renders nothing when nobody is signed in', async () => {
    await renderHeader(null);

    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('link', { name: 'My account' })).toBeNull();
  });
});
