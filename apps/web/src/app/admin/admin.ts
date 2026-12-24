import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { State } from '../layout/state';

/** The place of the admin pages. T-17 and T-19 build them. */
@Component({
  selector: 'app-admin',
  imports: [State, TranslocoPipe],
  template: `<div class="wrap page">
    <div class="head">
      <h1 tabindex="-1">{{ 'admin.title' | transloco }}</h1>
    </div>
    <app-state kind="empty" heading="admin.emptyTitle" text="admin.emptyText" />
  </div>`,
})
export class Admin {}
