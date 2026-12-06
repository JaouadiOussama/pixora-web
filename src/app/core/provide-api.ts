import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
  withXsrfConfiguration,
} from '@angular/common/http';
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { client } from '../api/client.gen';
import { unauthorizedInterceptor } from './auth/unauthorized-interceptor';

/**
 * How the app talks to the gateway: `HttpClient` with the 401 handling and the XSRF header
 * (same origin only), and the generated client wired to it.
 */
export function provideApi(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(
      withInterceptors([unauthorizedInterceptor]),
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
    ),
    provideAppInitializer(() => {
      // The contract's server is `/` (same origin); as a base URL it would make `//api/v1/me`.
      client.setConfig({ baseUrl: '', httpClient: inject(HttpClient) });
    }),
  ]);
}
