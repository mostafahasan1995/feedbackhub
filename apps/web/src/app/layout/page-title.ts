import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of, Subject, switchMap } from 'rxjs';

/** "Board · FeedbackHub": the route's `title`, a translation key, then the name of the app. */
@Injectable()
class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private readonly key = new Subject<string | undefined>();

  constructor() {
    super();
    // selectTranslate speaks again after a change of language.
    this.key
      .pipe(
        switchMap((key) => (key ? this.transloco.selectTranslate<string>(key) : of(''))),
        takeUntilDestroyed(),
      )
      .subscribe((page) => this.title.setTitle(page ? `${page} · FeedbackHub` : 'FeedbackHub'));
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key.next(this.buildTitle(snapshot));
  }
}

export function providePageTitles(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: TitleStrategy, useClass: PageTitle }]);
}
