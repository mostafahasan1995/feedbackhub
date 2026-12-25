import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PluralPipe } from '../i18n/pipes';
import { Slide } from '../layout/slide';
import { FeedbackRequest } from '../requests/request';

/** The most voted open requests as columns, a link each. */
@Component({
  selector: 'app-chart',
  imports: [PluralPipe, RouterLink, Slide, TranslocoPipe],
  template: `<div
    class="cols"
    role="group"
    [attr.aria-label]="'board.chart' | transloco"
    [appSlide]="requests()"
  >
    @for (request of requests(); track request.id) {
      <a
        class="col"
        [class.mine]="request.hasVoted"
        [attr.data-k]="request.id"
        [routerLink]="['/requests', request.id]"
        [style.height.px]="height(request)"
      >
        <b aria-hidden="true">{{ request.voteCount }}</b>
        <span dir="auto">{{ request.title }}</span>
        <span class="sr">{{ 'request.votes' | plural: request.voteCount }}</span>
      </a>
    }
  </div>`,
})
export class Chart {
  /** The most voted first. */
  readonly requests = input.required<FeedbackRequest[]>();

  private readonly most = computed(() => this.requests()[0]?.voteCount || 1);

  /** The numbers are the prototype's: 104 px hold the text, 146 px more for the most voted. */
  protected height(request: FeedbackRequest): number {
    return Math.round(104 + (146 * request.voteCount) / this.most());
  }
}
