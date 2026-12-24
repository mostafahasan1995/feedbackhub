import {
  afterNextRender,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from './bootstrap/bootstrap-store';
import { Header } from './layout/header';
import { focusHeadingAfterNavigation } from './layout/page-focus';
import { Toasts } from './messages/toasts';
import { Refused } from './pages/refused';
import { NewRequestDialog } from './requests/new-request';

@Component({
  selector: 'app-root',
  imports: [Header, NewRequestDialog, Refused, RouterOutlet, Toasts, TranslocoPipe],
  template: `
    <a class="skip" href="#main" (click)="skipToContent($event)">
      {{ 'shell.skip' | transloco }}
    </a>
    @if (bootstrap.status() !== 'refused') {
      <app-header />
    }
    <main id="main" tabindex="-1" #main>
      <!-- Not a route: whatever address a refused user opens or goes back to, this is the page. -->
      @if (bootstrap.status() === 'refused') {
        <app-refused />
      } @else {
        <router-outlet />
      }
    </main>
    <app-new-request />
    <app-toasts />
  `,
})
export class App {
  protected readonly bootstrap = inject(BootstrapStore);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    focusHeadingAfterNavigation(this.main);
    // The sign-in is done when this component is created. Nothing waits for the answer.
    this.bootstrap.load();

    const injector = inject(Injector);
    effect(() => {
      if (this.bootstrap.status() !== 'refused') return;
      afterNextRender(() => this.main().nativeElement.querySelector('h1')?.focus(), { injector });
    });
  }

  /** With `<base href="/">`, the plain link would leave the page and open `/#main`. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
