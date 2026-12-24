import { Component, computed, inject } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { NewRequest } from '../requests/new-request';
import { Avatar, initials } from './avatar';
import { Icon } from './icon';
import { Mark } from './mark';

@Component({
  selector: 'app-header',
  imports: [Avatar, Icon, Mark, RouterLink, RouterLinkActive, TranslocoPipe],
  templateUrl: './header.html',
})
export class Header {
  protected readonly session = inject(Session);
  protected readonly newRequest = inject(NewRequest);
  protected readonly bootstrap = inject(BootstrapStore);

  /** The name in our database, which the user can change. Until it is there, the token's name. */
  protected readonly name = computed(
    () => this.bootstrap.data()?.user.displayName ?? this.session.name,
  );

  protected readonly initials = computed(() => initials(this.name()));

  /** The board stays the current page when its filters change the query. */
  protected readonly samePath: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
}
