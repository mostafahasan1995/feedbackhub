import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, of, Subscription } from 'rxjs';
import { showsItsOwnErrors } from '../api/api-error';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { PluralPipe } from '../i18n/pipes';
import { FeedbackRequest } from './request';

type Found = Pick<FeedbackRequest, 'id' | 'title' | 'voteCount'>;

const TYPING_STOPS = 300;
const AT_LEAST = 3;

/**
 * Requests that look like the title that is being written. It only helps: when the call fails,
 * the form goes on without it.
 */
@Component({
  selector: 'app-similar',
  imports: [PluralPipe, TranslocoPipe],
  // Always there: a screen reader reads only what comes into it.
  template: `<div role="status">
    @if (found().length > 0) {
      <div class="dupe">
        <b>{{ 'form.similar' | transloco }}</b>
        @for (request of found(); track request.id) {
          <div>
            <a [href]="'/requests/' + request.id" target="_blank"
              ><bdi>{{ request.title }}</bdi
              ><span class="sr"> {{ 'form.newTab' | transloco }}</span></a
            >
            <span>{{ 'form.votes' | plural: request.voteCount }}</span>
          </div>
        }
      </div>
    }
  </div>`,
})
export class Similar {
  readonly title = input.required<string>();

  private readonly http = inject(HttpClient);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly isOn = computed(() => this.bootstrap.data()?.features.similarRequests === true);
  protected readonly found = signal<readonly Found[]>([]);

  constructor() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let call: Subscription | undefined;
    const stop = () => {
      clearTimeout(timer);
      // An answer for an older title must not come any more.
      call?.unsubscribe();
    };
    effect(() => {
      const title = this.title().trim();
      stop();
      if (!this.isOn() || [...title].length < AT_LEAST) {
        this.found.set([]);
        return;
      }
      timer = setTimeout(() => {
        call = this.http
          .get<Found[]>('/api/requests/similar', {
            params: { title },
            context: showsItsOwnErrors(),
          })
          .pipe(catchError(() => of([])))
          .subscribe((found) => this.found.set(found));
      }, TYPING_STOPS);
    });
    inject(DestroyRef).onDestroy(stop);
  }
}
