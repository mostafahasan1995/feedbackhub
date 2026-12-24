import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

/** What the admin pages share. Each page is one link. */
@Component({
  selector: 'app-admin',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  template: `<div class="wrap page">
    <div class="head">
      <h1 tabindex="-1">{{ 'admin.title' | transloco }}</h1>
    </div>
    <nav class="tabs" [attr.aria-label]="'admin.sections' | transloco">
      <a routerLink="lists" routerLinkActive ariaCurrentWhenActive="page">{{
        'admin.lists' | transloco
      }}</a>
      <a routerLink="settings" routerLinkActive ariaCurrentWhenActive="page">{{
        'admin.rules' | transloco
      }}</a>
      <a routerLink="invitations" routerLinkActive ariaCurrentWhenActive="page">{{
        'invite.title' | transloco
      }}</a>
    </nav>
    <router-outlet />
  </div>`,
})
export class Admin {}
