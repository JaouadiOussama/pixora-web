import { signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { Auth } from '../core/auth/auth';
import { Account } from './account';

describe('Account', () => {
  it('shows the username and the email of the signed-in user', async () => {
    const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
    await render(Account, { providers: [{ provide: Auth, useValue: { user: signal(user) } }] });

    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeTruthy();
    expect(screen.getByText('Username').nextElementSibling?.textContent).toBe('ada');
    expect(screen.getByText('Email').nextElementSibling?.textContent).toBe('ada@example.com');
  });

  it('offers no "create your profile" step', async () => {
    const user = { id: 'u-1', username: 'ada', email: 'ada@example.com' };
    await render(Account, { providers: [{ provide: Auth, useValue: { user: signal(user) } }] });

    expect(screen.queryByText(/profile/i)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
