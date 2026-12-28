import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { allMine, isNewestFirst, NEWEST_FIRST, readView, toAddress } from '../board/view';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { NewRequest } from '../requests/new-request';
import { Avatar, initials } from './avatar';
import { Cut } from './cut';
import { Icon } from './icon';
import { Mark } from './mark';

@Component({
  selector: 'app-header',
  imports: [Avatar, Cut, Icon, Mark, RouterLink, TranslocoPipe],
  templateUrl: './header.html',
})
export class Header {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly newRequest = inject(NewRequest);
  protected readonly bootstrap = inject(BootstrapStore);

  /** The name in our database, which the user can change. Until it is there, the token's name. */
  protected readonly name = computed(
    () => this.bootstrap.data()?.user.displayName ?? this.session.name,
  );

  protected readonly initials = computed(() => initials(this.name()));

  /** The board is the current page whatever its filters are, and also the place of each request. */
  private readonly address = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /**
   * For an admin: the address of the newest requests, without the filters of the defaults.
   * Nothing when the board opens with them anyway: two links to one view help nobody.
   */
  protected readonly recent = computed(() => {
    const settings = this.bootstrap.data()?.settings;
    if (!settings || !this.session.isAdmin) return undefined;
    const address = toAddress(NEWEST_FIRST, settings);
    return Object.keys(address).length > 0 ? address : undefined;
  });
  protected readonly mine = computed(() => {
    const settings = this.bootstrap.data()?.settings;
    return settings ? toAddress(allMine(settings), settings) : { mine: true };
  });
  private readonly path = computed(() => this.address().split(/[?#]/)[0]);
  /** The page shows what "Recent" opens, on any of its pages. */
  protected readonly onRecent = computed(() => {
    const settings = this.bootstrap.data()?.settings;
    if (!settings || !this.recent() || this.path() !== '/') return null;
    const { queryParamMap } = this.router.parseUrl(this.address());
    return isNewestFirst(readView(queryParamMap, settings)) ? 'page' : null;
  });
  protected readonly onBoard = computed(() => {
    if (this.path() === '/') return this.onRecent() ? null : 'page';
    return this.path().startsWith('/requests/') ? 'true' : null;
  });
  protected readonly onTriage = computed(() => (this.path() === '/triage' ? 'page' : null));
  protected readonly onAdmin = computed(() => (this.path().startsWith('/admin/') ? 'page' : null));
}
