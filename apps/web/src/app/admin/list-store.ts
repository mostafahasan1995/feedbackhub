import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { catchError, concatMap, map, Observable, of, Subject, tap } from 'rxjs';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { Loader } from '../api/loader';
import { BootstrapData } from '../bootstrap/bootstrap-data';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Named } from '../i18n/pipes';
import { Messages } from '../messages/messages';
import { SaveState } from '../settings/settings-store';

export type StatusColor = BootstrapData['statuses'][number]['color'];

export type Kind = 'categories' | 'statuses';

/** One row of `GET /api/admin/categories` or `GET /api/admin/statuses`. */
export interface AdminItem extends Named {
  id: string;
  /** False: retired. It stays on its requests, but nobody can choose it. */
  isActive: boolean;
  requestCount: number;
  color?: StatusColor;
  /** Null means "closed without work". */
  progress?: number | null;
  isDefault?: boolean;
}

export type ItemChange = Partial<
  Pick<AdminItem, 'name' | 'nameAr' | 'isActive' | 'color' | 'progress'> & { isDefault: true }
>;

interface Task {
  send: () => Observable<unknown>;
  /** The message when it is saved. */
  saved: string;
  id?: string;
  change?: ItemChange;
  order?: string[];
  then?: (error?: ApiError) => void;
}

/** A row that is not in the order yet is a new one, and new ones are at the end. */
function inOrder(items: AdminItem[], order: string[]): AdminItem[] {
  const place = ({ id }: AdminItem) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...items].sort((a, b) => place(a) - place(b));
}

/** One of the two lists that people choose from. It lives as long as its place on the page. */
@Service({ autoProvided: false })
export class ListStore extends Loader<Kind, AdminItem[]> {
  private readonly http = inject(HttpClient);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly toasts = inject(Messages);
  private readonly tasks = new Subject<Task>();
  private readonly waiting = signal<readonly Task[]>([]);
  /** `<id>.<field>` of the changes that did not arrive. */
  private readonly refused = signal<readonly string[]>([]);
  private kind: Kind = 'categories';

  /** The list as if everything on its way were saved. */
  readonly shown = computed(() => {
    let items = this.value();
    for (const { id, change, order } of this.waiting()) {
      if (change)
        // Which one is the default changes two rows, so this waits for the API.
        items = items?.map((item) =>
          item.id === id ? { ...item, ...change, isDefault: item.isDefault } : item,
        );
      if (order) items = items && inOrder(items, order);
    }
    return items;
  });

  constructor() {
    const http = inject(HttpClient);
    const fetch = (kind: Kind) =>
      http.get<AdminItem[]>(`/api/admin/${kind}`, { context: showsItsOwnErrors() });
    super(fetch);
    // One after the other, and each time the whole list again: the other admins work on it too.
    // It does not end with the page. What the admin changed is saved, also after leaving.
    this.tasks
      .pipe(
        concatMap((task) =>
          task.send().pipe(
            map(() => undefined),
            catchError((error: ApiError) => of(error)),
            concatMap((error) => {
              if (error && error.status !== 404 && error.status !== 409) return of(error);
              return fetch(this.kind).pipe(
                tap((items) => this.update(() => items)),
                // The page then says that it has no list, and offers to try again.
                catchError(() => of(this.load(this.kind))),
                map(() => error),
              );
            }),
            tap((error) => this.finish(task, error)),
          ),
        ),
      )
      .subscribe();
  }

  open(kind: Kind): void {
    this.kind = kind;
    this.load(kind);
  }

  change(id: string, change: ItemChange, saved = 'settings.saved'): void {
    this.forget(id, change);
    this.run({
      id,
      change,
      saved,
      send: () => this.http.patch(this.url(id), change, { context: showsItsOwnErrors() }),
    });
  }

  add(item: Partial<AdminItem>, then: (error?: ApiError) => void): void {
    this.run({
      saved: 'lists.added',
      then,
      send: () => this.http.post(this.url(), item, { context: showsItsOwnErrors() }),
    });
  }

  order(order: string[], then: () => void): void {
    this.run({
      order,
      then,
      saved: 'settings.saved',
      send: () => {
        // The API wants every id. The calls before this one may have changed which ones there are.
        const ids = inOrder(this.value() ?? [], order).map(({ id }) => id);
        return this.http.put(this.url('order'), { ids }, { context: showsItsOwnErrors() });
      },
    });
  }

  remove(id: string, then: () => void): void {
    this.run({
      then,
      saved: 'lists.deleted',
      send: () => this.http.delete(this.url(id), { context: showsItsOwnErrors() }),
    });
  }

  saveState(id: string, field: keyof ItemChange): SaveState {
    if (this.waiting().some((task) => task.id === id && task.change && field in task.change))
      return 'saving';
    return this.refused().includes(`${id}.${field}`) ? 'failed' : 'saved';
  }

  private url(path = ''): string {
    return `/api/admin/${this.kind}${path && `/${path}`}`;
  }

  private run(task: Task): void {
    this.waiting.update((tasks) => [...tasks, task]);
    this.tasks.next(task);
  }

  private finish(task: Task, error?: ApiError): void {
    this.waiting.update((tasks) => tasks.filter((one) => one !== task));
    if (error) {
      const { id, change = {} } = task;
      this.refused.update((all) => [...all, ...Object.keys(change).map((key) => `${id}.${key}`)]);
      if (error.code === 'last_category') this.toasts.show('lists.lastCategory');
      else this.toasts.show(error.status === 409 ? 'lists.changed' : messageFor(error));
    } else {
      if (task.id && task.change) this.forget(task.id, task.change);
      this.toasts.show(task.saved);
      this.bootstrap.refresh();
    }
    task.then?.(error);
  }

  private forget(id: string, change: ItemChange): void {
    const sent = Object.keys(change).map((key) => `${id}.${key}`);
    this.refused.update((all) => all.filter((key) => !sent.includes(key)));
  }
}
