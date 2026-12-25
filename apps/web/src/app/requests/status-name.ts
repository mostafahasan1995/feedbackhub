import { Component, input } from '@angular/core';
import { RequestStatus } from './request';

/** The status: a circle that fills with the progress, or is crossed out, and the name beside it. */
@Component({
  selector: 'app-status-name',
  template: `<i
      class="pip"
      [class.no]="status().progress === null"
      [style.--c]="'var(--st-' + status().color + ')'"
      [style.--p]="status().progress ?? 0"
    ></i
    ><bdi>{{ status().name }}</bdi>`,
  host: { class: 'stat' },
})
export class StatusName {
  readonly status = input.required<RequestStatus>();
}
