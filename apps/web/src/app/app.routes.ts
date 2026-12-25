import { inject } from '@angular/core';
import { CanMatchFn, Routes } from '@angular/router';
import { Admin } from './admin/admin';
import { Invitations } from './admin/invitations';
import { Lists } from './admin/lists';
import { Rules } from './admin/rules';
import { Session } from './auth/session';
import { Board } from './board/board';
import { NotFound } from './pages/not-found';
import { Preferences } from './preferences/preferences';
import { RequestPage } from './request-page/request-page';
import { TriagePage } from './triage/triage-page';

/** Without the role the route does not match, so the address ends at "not found". */
const adminOnly: CanMatchFn = () => inject(Session).isAdmin;

/** `title` is a translation key. */
export const routes: Routes = [
  { path: '', component: Board, title: 'board.title' },
  { path: 'requests/:id', component: RequestPage, title: 'request.title' },
  { path: 'preferences', component: Preferences, title: 'preferences.title' },
  { path: 'triage', component: TriagePage, canMatch: [adminOnly], title: 'triage.title' },
  {
    path: 'admin',
    component: Admin,
    canMatch: [adminOnly],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'lists' },
      { path: 'lists', component: Lists, title: 'admin.lists' },
      { path: 'settings', component: Rules, title: 'admin.rules' },
      { path: 'invitations', component: Invitations, title: 'invite.title' },
    ],
  },
  // Without this route, the router would drop an unknown address and show the board's.
  { path: '**', component: NotFound, title: 'notFound.title' },
];
