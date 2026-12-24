import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { State } from '../layout/state';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, State, TranslocoPipe],
  template: `<div class="wrap page">
    <app-state kind="empty" heading="notFound.title" text="notFound.text" [wholePage]="true">
      <a class="btn" routerLink="/">{{ 'notFound.back' | transloco }}</a>
    </app-state>
  </div>`,
})
export class NotFound {}
