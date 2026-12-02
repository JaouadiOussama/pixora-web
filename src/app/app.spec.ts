import { render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  it('shows the page content inside a main landmark', async () => {
    await render(App, { providers: [provideRouter([])] });

    expect(screen.getByRole('main')).toBeTruthy();
  });
});
