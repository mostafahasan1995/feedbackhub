import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { NEWEST_FIRST, toAddress } from '../board/view';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { NewRequest } from '../requests/new-request';
import { Avatar, initials } from './avatar';
import { Icon } from './icon';
import { Mark } from './mark';

@Component({
  selector: 'app-header',
  imports: [Avatar, Icon, Mark, RouterLink, TranslocoPipe],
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
  /** For an admin: the address of the newest requests, without the filters of the defaults. */
  protected readonly recent = computed(() => {
    const settings = this.bootstrap.data()?.settings;
    return settings && this.session.isAdmin ? toAddress(NEWEST_FIRST, settings) : undefined;
  });
  private readonly path = computed(() => this.address().split(/[?#]/)[0]);
  protected readonly onBoard = computed(() => {
    if (this.path() === '/') return 'page';
    return this.path().startsWith('/requests/') ? 'true' : null;
  });
  protected readonly onTriage = computed(() => (this.path() === '/triage' ? 'page' : null));
  protected readonly onAdmin = computed(() => (this.path().startsWith('/admin/') ? 'page' : null));
}
