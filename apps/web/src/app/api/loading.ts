import { computed, Service, signal } from '@angular/core';
import { defer, finalize, MonoTypeOperatorFunction } from 'rxjs';

/** Whether a call is running that the open page needs. Until it is done, the page can still grow. */
@Service()
export class Loading {
  private readonly calls = signal(0);
  readonly busy = computed(() => this.calls() > 0);

  /** For a call that fills a part of the page. */
  track<Answer>(): MonoTypeOperatorFunction<Answer> {
    return (call) =>
      defer(() => {
        this.calls.update((count) => count + 1);
        return call.pipe(finalize(() => this.calls.update((count) => count - 1)));
      });
  }
}
