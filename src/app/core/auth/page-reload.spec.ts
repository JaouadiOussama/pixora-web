import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { PageReload } from './page-reload';

describe('PageReload', () => {
  it('reloads the whole page', () => {
    const reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { location: { reload } } }],
    });

    TestBed.inject(PageReload).start();

    expect(reload).toHaveBeenCalledOnce();
  });
});
