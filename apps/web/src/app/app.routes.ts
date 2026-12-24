import { inject } from '@angular/core';
import { CanMatchFn, Routes } from '@angular/router';
import { Admin } from './admin/admin';
import { Session } from './auth/session';
import { Board } from './board/board';
import { NotFound } from './pages/not-found';
import { RequestPage } from './request-page/request-page';

/** Without the role the route does not match, so the address ends at "not found". */
const adminOnly: CanMatchFn = () => inject(Session).isAdmin;

/** `title` is a translation key. */
export const routes: Routes = [
  { path: '', component: Board, title: 'board.title' },
  { path: 'requests/:id', component: RequestPage, title: 'request.title' },
  { path: 'admin', component: Admin, title: 'admin.title', canMatch: [adminOnly] },
  // Without this route, the router would drop an unknown address and show the board's.
  { path: '**', component: NotFound, title: 'notFound.title' },
];
