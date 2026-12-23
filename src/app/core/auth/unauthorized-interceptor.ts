import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import type { GetCurrentUserData } from '../../api';
import { Auth } from './auth';
import { LoginRedirect } from './login-redirect';

const currentUserUrl = '/api/v1/me' satisfies GetCurrentUserData['url'];

/**
 * Any 401 from `/api/**` means the session is gone (expired after 30 idle minutes, or never
 * there), so the current user is cleared and the user logs in again. Reading `/api/v1/me` is
 * the question "who is signed in?": its 401 is an answer for `Auth`, so a public page can still
 * show up.
 */
export const unauthorizedInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const login = inject(LoginRedirect);

  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 401 &&
          request.url.startsWith('/api/') &&
          !(request.method === 'GET' && request.url === currentUserUrl)
        ) {
          auth.clear();
          login.start();
        }
      },
    }),
  );
};
