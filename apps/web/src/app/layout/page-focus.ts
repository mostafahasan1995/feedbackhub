import { Location } from '@angular/common';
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
  const location = inject(Location);
  /** The mark of the page that is on the screen. */
  let current = '';
  /** Where the page must go. `undefined`: nowhere, the user is in charge. */
  const place = signal<number | undefined>(undefined);
  let goal: number | undefined;

  history.scrollRestoration = 'manual';
  router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
    if (event instanceof NavigationStart) {
      // A page that has not reached its place yet still has it.
      if (current) savePlace(current, place() ?? window.scrollY);
      const mark = (event.restoredState as Marked)?.mark;
      goal = mark ? findPlace(mark) : undefined;
    } else if (event instanceof NavigationEnd) {
      place.set(undefined);
      current = markEntry(location, event.id);
      // The new page draws itself first. Only then is it known what it loads.
      afterNextRender(() => place.set(goal), { injector });
    }
  });

  merge(...['wheel', 'touchstart', 'pointerdown', 'keydown'].map((type) => fromEvent(window, type)))
    .pipe(
      filter((event) => !(event instanceof KeyboardEvent && isOnTheWay(event))),
      takeUntilDestroyed(),
    )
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

/**
 * "Back" or "forward" by the keyboard: Alt or Cmd, and then an arrow or, on a Mac, a bracket. They
 * move nothing on this page. The same keys with other ones do, for example Cmd and the arrow up.
 */
const isOnTheWay = ({ key, altKey, metaKey }: KeyboardEvent) =>
  (altKey || metaKey) && ['Alt', 'Meta', 'ArrowLeft', 'ArrowRight', '[', ']'].includes(key);

type Marked = { mark?: string } | null;

/**
 * Gives the page's entry in the browser's history a mark, and keeps the one it has. The ids of the
 * router do not do: they start again at 1 after a reload, while the older entries keep theirs.
 */
function markEntry(location: Location, id: number): string {
  const state = location.getState() as Marked;
  if (state?.mark) return state.mark;
  const mark = `${Date.now()}-${id}`;
  location.replaceState(location.path(true), '', { ...state, mark });
  return mark;
}

/** How far a page was scrolled when the user left it. It lives as long as the tab. */
function savePlace(mark: string, top: number): void {
  try {
    sessionStorage.setItem(`place.${mark}`, String(top));
  } catch {
    // The browser blocks storage, or it is full. Then "back" leads to the top.
  }
}

function findPlace(mark: string): number | undefined {
  try {
    const top = sessionStorage.getItem(`place.${mark}`);
    return top === null ? undefined : Number(top);
  } catch {
    return undefined;
  }
}
