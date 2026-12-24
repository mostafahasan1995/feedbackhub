import { Component } from '@angular/core';
import { AdminList } from './admin-list';

/** What people choose from: the categories and the statuses. */
@Component({
  selector: 'app-lists',
  imports: [AdminList],
  template: `<app-admin-list kind="categories" /><app-admin-list kind="statuses" />`,
})
export class Lists {}
