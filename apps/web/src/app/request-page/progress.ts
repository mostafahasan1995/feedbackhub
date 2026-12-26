import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { ListNamePipe } from '../i18n/pipes';
import { RequestStatus } from '../requests/request';
import { StatusName } from '../requests/status-name';

/** How far the request is: all steps, or a box when it is closed without work. */
@Component({
  selector: 'app-progress',
  imports: [ListNamePipe, StatusName, TranslocoPipe],
  template: `@if (status().progress === null) {
      <div class="box">
        <app-status-name [status]="status()" />
        <p class="soft">{{ 'request.declined' | transloco }}</p>
      </div>
    } @else {
      <ol class="track" [attr.aria-label]="'request.progress' | transloco">
        @for (step of steps(); track step.id; let index = $index) {
          <li
            [class.past]="index < at()"
            [class.now]="index === at()"
            [attr.aria-current]="index === at() ? 'step' : null"
          >
            <bdi>{{ step.name | listName }}</bdi>
          </li>
        }
      </ol>
    }`,
})
export class Progress {
  readonly status = input.required<RequestStatus>();
  private readonly bootstrap = inject(BootstrapStore);

  /** The statuses in use, and the request's own when it is retired. */
  protected readonly steps = computed(() => {
    const now = this.status();
    const steps: RequestStatus[] = (this.bootstrap.data()?.statuses ?? []).filter(
      ({ progress }) => progress !== null,
    );
    if (steps.some(({ id }) => id === now.id)) return steps;
    const after = steps.findIndex(({ progress }) => (progress ?? 0) > (now.progress ?? 0));
    const place = after < 0 ? steps.length : after;
    return [...steps.slice(0, place), now, ...steps.slice(place)];
  });
  protected readonly at = computed(() =>
    this.steps().findIndex(({ id }) => id === this.status().id),
  );
}
