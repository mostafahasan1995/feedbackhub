import { inject } from '@angular/core';
import { CanMatchFn, Routes } from '@angular/router';
import { Admin } from './admin/admin';
import { Session } from './auth/session';
import { Board } from './board/board';
import { BootstrapStore } from './bootstrap/bootstrap-store';
import { NotFound } from './pages/not-found';
import { Refused } from './pages/refused';

/** Without the role the route does not match, so the address ends at "not found". */
const adminOnly: CanMatchFn = () => inject(Session).isAdmin;
const refusedOnly: CanMatchFn = () => inject(BootstrapStore).status() === 'refused';

/** `title` is a translation key. */
export const routes: Routes = [
  { path: '', component: Board, title: 'board.title' },
  { path: 'admin', component: Admin, title: 'admin.title', canMatch: [adminOnly] },
  // `App` opens it and keeps the address, so nobody sees this path.
  { path: 'refused', component: Refused, title: 'refused.title', canMatch: [refusedOnly] },
  // Without this route, the router would drop an unknown address and show the board's.
  { path: '**', component: NotFound, title: 'notFound.title' },
];
