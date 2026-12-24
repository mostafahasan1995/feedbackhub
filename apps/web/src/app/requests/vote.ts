import { Component, input } from '@angular/core';
import { PluralPipe } from '../i18n/pipes';
import { SHAPE } from '../layout/mark';
import { FeedbackRequest } from './request';

/** The number of votes in the brand shape. T-13 makes it a button. */
@Component({
  selector: 'app-vote',
  imports: [PluralPipe],
  template: `<div
    class="vote"
    [class.big]="big()"
    role="img"
    [attr.aria-label]="'request.votes' | plural: request().voteCount"
  >
    <svg viewBox="0 0 56 64" aria-hidden="true"><path [attr.d]="shape" /></svg>
    <span>{{ request().voteCount }}</span>
  </div>`,
})
export class Vote {
  readonly request = input.required<Pick<FeedbackRequest, 'voteCount'>>();
  /** The size on the request page. */
  readonly big = input(false);
  protected readonly shape = SHAPE;
}
