import { Component, inject } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { Session } from '../auth/session';
import { Avatar } from './avatar';
import { Icon } from './icon';
import { Mark } from './mark';

@Component({
  selector: 'app-header',
  imports: [Avatar, Icon, Mark, RouterLink, RouterLinkActive],
  templateUrl: './header.html',
})
export class Header {
  protected readonly session = inject(Session);

  /** The board stays the current page when its filters change the query. */
  protected readonly samePath: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
}
