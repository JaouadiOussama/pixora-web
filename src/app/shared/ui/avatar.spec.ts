import { render, screen } from '@testing-library/angular';
import { Avatar } from './avatar';

describe('Avatar', () => {
  it('shows the default picture, named after the user', async () => {
    await render(Avatar, { inputs: { username: 'sara.k' } });

    expect(screen.getByRole('img', { name: 'Profile photo of sara.k' })).toBeTruthy();
  });
});
