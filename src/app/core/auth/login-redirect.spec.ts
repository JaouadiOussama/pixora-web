import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { LoginRedirect } from './login-redirect';

describe('LoginRedirect', () => {
  it('navigates the whole page to the gateway login endpoint', () => {
    const assign = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { location: { assign } } }],
    });

    TestBed.inject(LoginRedirect).start();

    expect(assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/keycloak');
  });

  it('navigates the whole page to the gateway sign-up entry', () => {
    const assign = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { location: { assign } } }],
    });

    TestBed.inject(LoginRedirect).startSignUp();

    expect(assign).toHaveBeenCalledExactlyOnceWith('/oauth2/signup/keycloak');
  });
});
