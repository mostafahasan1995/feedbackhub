import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { ListNamePipe } from '../i18n/pipes';
import { StatusName } from '../requests/status-name';
import { View } from './view';

type Change = Partial<Pick<View, 'mine' | 'status' | 'category'>>;

/** The rail beside the list: whose requests, which status, which category. */
@Component({
  selector: 'app-filters',
  imports: [ListNamePipe, StatusName, TranslocoPipe],
  templateUrl: './filters.html',
})
export class Filters {
  readonly view = input.required<View>();
  readonly choose = output<Change>();

  private readonly bootstrap = inject(BootstrapStore);
  protected readonly statuses = computed(() => this.bootstrap.data()?.statuses ?? []);
  protected readonly categories = computed(() => this.bootstrap.data()?.categories ?? []);
}
