import { afterNextRender, effect, ElementRef, inject, Injector, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter, fromEvent, map, merge, pairwise } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Loading } from '../api/loading';

/**
 * What a browser does by itself when a page loads, and a single-page app must do by hand:
 * start at the top, and tell the keyboard and the screen reader that the page is new.
 * A change of only the query (a filter, a page number) is not a new page.
 */
export function focusHeadingAfterNavigation(main: () => ElementRef<HTMLElement>): void {
  const router = inject(Router);
  const injector = inject(Injector);
  const knowsThePlace = restorePlaceOnBack(router, injector);

  router.events
    .pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.split(/[?#]/)[0]),
      pairwise(),
      filter(([from, to]) => from !== to),
      takeUntilDestroyed(),
    )
    .subscribe(() => {
      afterNextRender(
        () => {
          const page = main().nativeElement;
          if (!knowsThePlace()) window.scrollTo(0, 0);
          page.classList.remove('enter');
          void page.offsetWidth; // Restarts the animation.
          page.classList.add('enter');
          page.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
        },
        { injector },
      );
    });
}

/**
 * On "back" the browser would scroll at once, while the page is still empty and too short. So the
 * app does it: at once as far as it goes, and again when everything that the page loads is there.
 * Tells whether "back" has led to a page whose place is known.
 */
function restorePlaceOnBack(router: Router, injector: Injector): () => boolean {
  const loading = inject(Loading);
  /** How far each visited page was scrolled when the user left it, by the id of its navigation. */
  const places = new Map<number, number>();
  let current = 0;
  /** Where the page must go. `undefined`: nowhere, the user is in charge. */
  const place = signal<number | undefined>(undefined);
  let goal: number | undefined;

  history.scrollRestoration = 'manual';
  router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
    if (event instanceof NavigationStart) {
      places.set(current, window.scrollY);
      place.set(undefined);
      goal = event.restoredState ? places.get(event.restoredState.navigationId) : undefined;
    } else if (event instanceof NavigationEnd) {
      current = event.id;
      // The new page draws itself first. Only then is it known what it loads.
      afterNextRender(() => place.set(goal), { injector });
    }
  });

  merge(...['wheel', 'touchstart', 'pointerdown', 'keydown'].map((type) => fromEvent(window, type)))
    .pipe(takeUntilDestroyed())
    .subscribe(() => place.set(undefined));

  effect(() => {
    const top = place();
    loading.busy();
    if (top === undefined) return;
    afterNextRender(
      () => {
        // The user, or another navigation, was quicker than this render.
        if (place() !== top) return;
        window.scrollTo(0, top);
        // Too short for it: more may come, for example the comments after the request.
        if (!loading.busy() && Math.abs(window.scrollY - top) <= 1) place.set(undefined);
      },
      { injector },
    );
  });
  return () => goal !== undefined;
}
