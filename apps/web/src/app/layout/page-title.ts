import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** "Board · FeedbackHub": the route's `title`, then the name of the app. */
@Injectable()
class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    this.title.setTitle(page ? `${page} · FeedbackHub` : 'FeedbackHub');
  }
}

export function providePageTitles(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: TitleStrategy, useClass: PageTitle }]);
}
