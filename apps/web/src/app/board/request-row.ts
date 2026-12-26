import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ListNamePipe, PluralPipe } from '../i18n/pipes';
import { Icon } from '../layout/icon';
import { Marked } from '../layout/marked';
import { Byline } from '../requests/byline';
import { FeedbackRequest } from '../requests/request';
import { StatusName } from '../requests/status-name';
import { Vote } from '../requests/vote';

@Component({
  selector: 'app-request-row',
  imports: [
    Byline,
    Icon,
    ListNamePipe,
    Marked,
    PluralPipe,
    RouterLink,
    StatusName,
    TranslocoPipe,
    Vote,
  ],
  templateUrl: './request-row.html',
  host: {
    class: 'item',
    role: 'article',
    '[class.pin]': 'request().pinned',
    '[attr.data-k]': 'request().id',
  },
})
export class RequestRow {
  readonly request = input.required<FeedbackRequest>();
  /** Its matches are marked. */
  readonly search = input('');
  readonly voteToggled = output();
}
