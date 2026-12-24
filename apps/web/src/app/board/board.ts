import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { State } from '../layout/state';

/** The start page. T-11 puts the list of requests in the place of the empty state. */
@Component({
  selector: 'app-board',
  imports: [State, TranslocoPipe],
  template: `
    <section class="hero">
      <div class="wrap">
        <div class="pitch">
          <h1 tabindex="-1">{{ 'board.heading' | transloco }}</h1>
        </div>
      </div>
    </section>
    <div class="wrap page">
      @switch (bootstrap.status()) {
        @case ('ready') {
          <app-state kind="empty" heading="board.emptyTitle" text="board.emptyText" />
        }
        @case ('error') {
          <app-state
            kind="error"
            heading="board.errorTitle"
            text="board.errorText"
            [canRetry]="true"
            [busy]="bootstrap.retrying()"
            (retry)="bootstrap.retry()"
          />
        }
        @default {
          <app-state kind="loading" heading="board.loading" />
        }
      }
    </div>
  `,
})
export class Board {
  protected readonly bootstrap = inject(BootstrapStore);
}
