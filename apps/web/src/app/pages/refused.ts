import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { State } from '../layout/state';

/** For a user whom the registration policy keeps out. The only way on is another account. */
@Component({
  selector: 'app-refused',
  imports: [State, TranslocoPipe],
  template: `<div class="wrap page">
    <app-state kind="error" heading="refused.title" text="refused.text" [wholePage]="true">
      @if (bootstrap.refusal(); as reason) {
        <p>
          {{ 'refused.reason' | transloco }} <span lang="en">{{ reason }}</span>
        </p>
      }
      <button type="button" class="btn" (click)="session.signOut()">
        {{ 'shell.signOut' | transloco }}
      </button>
    </app-state>
  </div>`,
})
export class Refused {
  protected readonly bootstrap = inject(BootstrapStore);
  protected readonly session = inject(Session);
}
