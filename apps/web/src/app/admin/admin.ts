import { Component, ElementRef, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Cut } from '../layout/cut';

/** What the admin pages share. Each page is one link. */
@Component({
  selector: 'app-admin',
  imports: [Cut, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  template: `<div class="wrap page">
    <div class="head">
      <h1 tabindex="-1">{{ 'admin.title' | transloco }}</h1>
    </div>
    <nav class="tabs" appCut [attr.aria-label]="'admin.sections' | transloco">
      @for (page of pages; track page.path) {
        <a
          [routerLink]="page.path"
          routerLinkActive
          ariaCurrentWhenActive="page"
          (isActiveChange)="showCurrent()"
          >{{ page.title | transloco }}</a
        >
      }
    </nav>
    <router-outlet />
  </div>`,
})
export class Admin {
  protected readonly pages = [
    { path: 'lists', title: 'admin.lists' },
    { path: 'settings', title: 'admin.rules' },
    { path: 'invitations', title: 'invite.title' },
  ];
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** On a narrow screen the row of tabs scrolls, and the last one can be out of sight. */
  protected showCurrent(): void {
    this.host
      .querySelector('.tabs [aria-current]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
