import { Routes } from '@angular/router';
import { Board } from './board/board';
import { NotFound } from './pages/not-found';

export const routes: Routes = [
  { path: '', component: Board, title: 'Board' },
  // Without this route, the router would drop an unknown address and show the board's.
  { path: '**', component: NotFound, title: 'Page not found' },
];
