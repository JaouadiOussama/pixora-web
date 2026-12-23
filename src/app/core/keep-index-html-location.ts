import { Location, LocationStrategy } from '@angular/common';
import { inject, Injectable, Provider } from '@angular/core';

/**
 * `Location` removes a trailing `/index.html` from every address before the router sees it, so
 * `/u/index.html`, the profile of a user with that name, would become `/u`. This one only removes
 * a trailing slash. It leaves the base href in place, which is right only while that is `/`.
 * `/index.html` itself now reaches the router, whose `**` route opens the start page.
 */
@Injectable()
class KeepIndexHtmlLocation extends Location {
  override normalize(url: string): string {
    return Location.stripTrailingSlash(url);
  }
}

export function provideKeepIndexHtmlLocation(): Provider {
  return {
    provide: Location,
    useFactory: () => new KeepIndexHtmlLocation(inject(LocationStrategy)),
  };
}
