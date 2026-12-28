import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { PluralPipe } from '../i18n/pipes';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { calm, Slide } from '../layout/slide';
import { State } from '../layout/state';
import { NewRequest } from '../requests/new-request';
import { FeedbackRequest } from '../requests/request';
import { RequestsApi } from '../requests/requests-api';
import { Votes } from '../requests/votes';
import { Chart } from './chart';
import { Filters } from './filters';
import { LastView } from './last-view';
import { OpenRequests } from './open-requests';
import { Pager } from './pager';
import { RequestList } from './request-list';
import { RequestRow } from './request-row';
import { defaultView, readView, toAddress, toApiQuery, View } from './view';

const SEARCH_WAITS = 300;

/** The start page. What it shows stands in the address, so a reload or a link shows the same. */
@Component({
  selector: 'app-board',
  imports: [
    Chart,
    Filters,
    Icon,
    KeepFocus,
    Pager,
    PluralPipe,
    RequestRow,
    Slide,
    State,
    TranslocoPipe,
  ],
  providers: [OpenRequests, RequestList],
  templateUrl: './board.html',
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class Board {
  protected readonly bootstrap = inject(BootstrapStore);
  protected readonly list = inject(RequestList);
  protected readonly open = inject(OpenRequests);
  protected readonly newRequest = inject(NewRequest);
  private readonly votes = inject(Votes);
  private readonly version = inject(RequestsApi).version;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly address = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly settings = computed(() => this.bootstrap.data()?.settings);
  /** `undefined` until the user's defaults are there. */
  protected readonly view = computed(() => {
    const settings = this.settings();
    return settings && readView(this.address(), settings);
  });
  /** As text, so that a new address for the same view does not load it again. */
  private readonly query = computed(() => {
    const view = this.view();
    return view && JSON.stringify(toApiQuery(view));
  });

  /** The text in the search box. It is ahead of the address while the user types. */
  protected readonly search = signal('');
  private searchInAddress = '';
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly filtered = computed(() => {
    const view = this.view();
    return !!view && !!(view.q.trim() || view.status || view.category);
  });

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly tools = viewChild<ElementRef<HTMLElement>>('tools');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    const lastView = inject(LastView);
    this.route.queryParams
      .pipe(takeUntilDestroyed())
      .subscribe((address) => lastView.address.set(address));

    effect(() => {
      const query = this.query();
      this.version();
      if (query) untracked(() => this.list.load(JSON.parse(query)));
    });
    effect(() => {
      this.version();
      if (this.settings()) untracked(() => this.open.load());
    });
    // "Back", a link or "Clear" changed the search in the address: the box follows.
    effect(() => {
      const inAddress = this.view()?.q ?? '';
      if (inAddress === this.searchInAddress) return;
      this.searchInAddress = inAddress;
      this.search.set(inAddress);
    });
    // The browser takes the focus away from a row, or a column of the chart, that moves. This runs
    // before they change.
    effect(() => {
      this.list.value();
      this.open.mostVoted();
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || !this.host.contains(focused)) return;
      // Does nothing for a row that is gone. That one is the task of `KeepFocus`.
      afterNextRender(() => focused.focus({ preventScroll: true }), { injector: this.injector });
    });
    // The last request of the last page is gone, or somebody wrote a number that is too high.
    effect(() => {
      const page = this.list.value();
      if (!page || page.items.length > 0 || page.total === 0) return;
      const last = Math.ceil(page.total / page.pageSize);
      untracked(() => this.go({ page: `${last}` }, true));
    });
  }

  /** The rows keep their order, also in "Most voted": the user's place must not jump away. */
  protected toggleVote(request: FeedbackRequest): void {
    this.votes.toggle(request);
  }

  protected type(text: string): void {
    this.search.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.change({}, true), SEARCH_WAITS);
  }

  /** A new filter or sort starts at the first page, with the search as it is in the box now. */
  protected change(change: Partial<View>, replace = false): void {
    const q = this.search();
    if (replace && q === this.searchInAddress) return;
    this.go({ q, page: '1', ...change }, replace);
  }

  protected turnTo(page: number): void {
    this.go({ page: `${page}` });
    // The button is below the list, and the new rows start above it.
    this.heading().nativeElement.focus({ preventScroll: true });
    this.tools()?.nativeElement.scrollIntoView({
      block: 'start',
      behavior: calm() ? 'auto' : 'smooth',
    });
  }

  protected clear(): void {
    this.go({ mine: '', status: '', category: '', q: '', page: '1' });
  }

  /** The way out of an address that the API refuses: whatever is wrong in it goes away. */
  protected reset(): void {
    const settings = this.settings();
    if (settings) this.go({ ...defaultView(settings), status: '', category: '' });
  }

  private go(change: Partial<View>, replaceUrl = false): void {
    clearTimeout(this.timer);
    const settings = this.settings();
    const view = this.view();
    if (!settings || !view) return;
    // The user has just typed and something else was quicker. A page number was for the old list.
    if (this.search() !== this.searchInAddress) change = { q: this.search(), ...change, page: '1' };
    if (change.q !== undefined) {
      this.searchInAddress = change.q;
      this.search.set(change.q);
    }
    const queryParams = toAddress({ ...view, ...change }, settings);
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl });
  }

  /** "/" goes to the search, unless the user is writing somewhere. */
  protected shortcut(event: Event): void {
    const { key, ctrlKey, metaKey, altKey, target } = event as KeyboardEvent;
    if (key !== '/' || ctrlKey || metaKey || altKey) return;
    if ((target as HTMLElement).closest?.('input, textarea, select, dialog')) return;
    const box = this.searchBox()?.nativeElement;
    if (!box) return;
    event.preventDefault();
    box.focus();
  }
}
