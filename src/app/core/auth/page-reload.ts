import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/** Loads the page again, so nothing of the old one stays on screen or in memory. */
@Injectable({ providedIn: 'root' })
export class PageReload {
  readonly #document = inject(DOCUMENT);

  start(): void {
    this.#document.location.reload();
  }
}
