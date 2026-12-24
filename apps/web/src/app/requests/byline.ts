import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { AgoPipe } from '../i18n/pipes';
import { FeedbackRequest } from './request';

/** "Alice Haddad, 3 days ago", or "You, 3 days ago". */
@Component({
  selector: 'app-byline',
  imports: [AgoPipe, TranslocoPipe],
  template: `{{
    'request.byline' | transloco: { name: name() || (unknown() | transloco), when: date() | ago }
  }}`,
})
export class Byline {
  readonly author = input.required<FeedbackRequest['author']>();
  readonly date = input.required<string>();

  private readonly session = inject(Session);
  private readonly isMe = computed(() => this.author()?.id === this.session.userId);
  protected readonly name = computed(() => (this.isMe() ? '' : this.author()?.displayName));
  /** The translation key for somebody without a name to show. */
  protected readonly unknown = computed(() => (this.isMe() ? 'request.you' : 'request.noAuthor'));
}
