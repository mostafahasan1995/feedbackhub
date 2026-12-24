import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { FeedbackRequest } from './request';

/** The name of an author: "You", the name, or a text for a deleted account. */
// Not pure: the text changes with the language.
@Pipe({ name: 'author', pure: false })
export class AuthorPipe implements PipeTransform {
  private readonly session = inject(Session);
  private readonly transloco = inject(TranslocoService);

  transform(author: FeedbackRequest['author']): string {
    if (!author) return this.transloco.translate('request.noAuthor');
    if (author.id === this.session.userId) return this.transloco.translate('request.you');
    return author.displayName;
  }
}
