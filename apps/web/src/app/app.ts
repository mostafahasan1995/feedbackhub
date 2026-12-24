import { Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from './bootstrap/bootstrap-store';
import { Header } from './layout/header';
import { focusHeadingAfterNavigation } from './layout/page-focus';
import { Toasts } from './messages/toasts';

@Component({
  selector: 'app-root',
  imports: [Header, RouterOutlet, Toasts, TranslocoPipe],
  template: `
    <a class="skip" href="#main" (click)="skipToContent($event)">
      {{ 'shell.skip' | transloco }}
    </a>
    @if (bootstrap.status() !== 'refused') {
      <app-header />
    }
    <main id="main" tabindex="-1" #main><router-outlet /></main>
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

    const router = inject(Router);
    effect(() => {
      if (this.bootstrap.status() === 'refused')
        void router.navigateByUrl('/refused', { skipLocationChange: true });
    });
  }

  /** With `<base href="/">`, the plain link would leave the page and open `/#main`. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
