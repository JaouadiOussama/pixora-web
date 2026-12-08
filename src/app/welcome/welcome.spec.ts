import { fireEvent, render, screen } from '@testing-library/angular';
import { LoginRedirect } from '../core/auth/login-redirect';
import { Welcome } from './welcome';

describe('Welcome', () => {
  async function setup() {
    const login = { start: vi.fn(), startSignUp: vi.fn() };
    await render(Welcome, { providers: [{ provide: LoginRedirect, useValue: login }] });
    return login;
  }

  it('offers the Pixora name and a "Log in" button', async () => {
    await setup();

    expect(screen.getByRole('heading', { level: 1, name: /pixora/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  });

  it('starts the login when "Log in" is clicked', async () => {
    const login = await setup();

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(login.start).toHaveBeenCalledOnce();
  });

  it('starts the sign-up when "Sign up" is clicked', async () => {
    const login = await setup();

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(login.startSignUp).toHaveBeenCalledOnce();
    expect(login.start).not.toHaveBeenCalled();
  });
});
