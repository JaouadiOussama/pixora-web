import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXsrfConfiguration } from '@angular/common/http';
import { Logout } from './logout';

describe('Logout', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXsrfConfiguration({ cookieName: 'XSRF-TOKEN' }))],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.cookie = 'XSRF-TOKEN=; max-age=0';
  });

  // jsdom does not navigate: the spy keeps the form that would have been submitted.
  const spyOnSubmit = () => vi.spyOn(HTMLFormElement.prototype, 'submit').mockReturnValue();

  it('submits a full-page POST form to /logout with the CSRF token in _csrf', () => {
    document.cookie = 'XSRF-TOKEN=csrf-123';
    const submit = spyOnSubmit();

    TestBed.inject(Logout).start();

    expect(submit).toHaveBeenCalledOnce();
    const form = submit.mock.contexts[0] as HTMLFormElement;
    expect(form.method).toBe('post');
    expect(form.getAttribute('action')).toBe('/logout');
    expect(form.querySelector<HTMLInputElement>('input[name="_csrf"]')?.value).toBe('csrf-123');
  });

  it('leaves no form behind in the page', () => {
    document.cookie = 'XSRF-TOKEN=csrf-123';
    spyOnSubmit();

    TestBed.inject(Logout).start();

    expect(document.querySelector('form')).toBeNull();
  });
});
