import { afterNextRender, ElementRef, inject, Injector } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter, map, pairwise } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/**
 * What a browser does by itself when a page loads, and a single-page app must do by hand:
 * start at the top, and tell the keyboard and the screen reader that the page is new.
 * A change of only the query (a filter, a page number) is not a new page.
 */
export function focusHeadingAfterNavigation(main: () => ElementRef<HTMLElement>): void {
  const router = inject(Router);
  const injector = inject(Injector);
  let back = false;

  router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
    if (event instanceof NavigationStart) back = event.navigationTrigger === 'popstate';
  });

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
          // On "back" the browser restores the old scroll position itself.
          if (!back) window.scrollTo(0, 0);
          page.classList.remove('enter');
          void page.offsetWidth; // Restarts the animation.
          page.classList.add('enter');
          page.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
        },
        { injector },
      );
    });
}
