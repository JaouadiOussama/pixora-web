import { signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { Auth } from '../core/auth/auth';
import { Start } from './start';

describe('Start', () => {
  it('greets the signed-in user by username', async () => {
    await render(Start, {
      providers: [{ provide: Auth, useValue: { user: signal({ username: 'ada' }) } }],
    });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('ada');
  });

  it('shows nothing private once there is no user', async () => {
    await render(Start, {
      providers: [{ provide: Auth, useValue: { user: signal(null) } }],
    });

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});
