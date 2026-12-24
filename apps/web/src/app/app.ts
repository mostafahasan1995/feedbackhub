import { Component, ElementRef, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from './layout/header';
import { focusHeadingAfterNavigation } from './layout/page-focus';

@Component({
  selector: 'app-root',
  imports: [Header, RouterOutlet],
  template: `
    <a class="skip" href="#main" (click)="skipToContent($event)">Skip to content</a>
    <app-header />
    <main id="main" tabindex="-1" #main><router-outlet /></main>
  `,
})
export class App {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    focusHeadingAfterNavigation(this.main);
  }

  /** With `<base href="/">`, the plain link would leave the page and open `/#main`. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
