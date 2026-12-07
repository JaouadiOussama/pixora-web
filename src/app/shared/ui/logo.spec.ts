import { render, screen } from '@testing-library/angular';
import { Logo } from './logo';

describe('Logo', () => {
  it('is announced as the Pixora name', async () => {
    await render(Logo);

    expect(screen.getByRole('img', { name: 'Pixora' })).toBeTruthy();
  });
});
