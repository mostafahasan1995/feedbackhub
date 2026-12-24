import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AgoPipe } from '../i18n/pipes';
import { AuthorPipe } from './author';
import { FeedbackRequest } from './request';

/** "Alice Haddad, 3 days ago", or "You, 3 days ago". */
@Component({
  selector: 'app-byline',
  imports: [AgoPipe, AuthorPipe, TranslocoPipe],
  template: `{{ 'request.byline' | transloco: { name: author() | author, when: date() | ago } }}`,
})
export class Byline {
  readonly author = input.required<FeedbackRequest['author']>();
  readonly date = input.required<string>();
}
