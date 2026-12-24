import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PageRestore } from './core/auth/page-restore';
import { Header } from './core/layout/header';

@Component({
  selector: 'app-root',
  imports: [Header, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-header />
    <main [hidden]="restore.checking()"><router-outlet /></main>
  `,
})
export class App {
  protected readonly restore = inject(PageRestore);
}
