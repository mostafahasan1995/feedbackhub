import {
  computed,
  EnvironmentProviders,
  inject,
  Injectable,
  makeEnvironmentProviders,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of, switchMap } from 'rxjs';
import { BootstrapStore } from '../bootstrap/bootstrap-store';

/** "Board · FeedbackHub": the route's `title`, a translation key, then the name of the app. */
@Injectable()
class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly route = signal<string | undefined>(undefined);
  /** The refusal page is not a route. It stands in the place of every page. */
  private readonly key = computed(() =>
    this.bootstrap.status() === 'refused' ? 'refused.title' : this.route(),
  );

  constructor() {
    super();
    // selectTranslate speaks again after a change of language.
    toObservable(this.key)
      .pipe(
        switchMap((key) => (key ? this.transloco.selectTranslate<string>(key) : of(''))),
        takeUntilDestroyed(),
      )
      .subscribe((page) => this.title.setTitle(page ? `${page} · FeedbackHub` : 'FeedbackHub'));
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.route.set(this.buildTitle(snapshot));
  }
}

export function providePageTitles(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: TitleStrategy, useClass: PageTitle }]);
}
