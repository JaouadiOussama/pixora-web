import { render, screen } from '@testing-library/angular';
import { Avatar } from './avatar';

describe('Avatar', () => {
  it('shows the default picture, named after the user', async () => {
    await render(Avatar, { inputs: { username: 'sara.k' } });

    expect(screen.getByRole('img', { name: 'Profile photo of sara.k' })).toBeTruthy();
  });

  it('shows the photo when there is one, under the same name', async () => {
    await render(Avatar, { inputs: { username: 'sara.k', photo: '/media/sara-128.jpg' } });

    const photo = screen.getByRole('img', { name: 'Profile photo of sara.k' });
    expect(photo.getAttribute('src')).toBe('/media/sara-128.jpg');
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });
});
