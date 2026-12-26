import { HttpRequest } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import Keycloak from 'keycloak-js';
import { firstValueFrom } from 'rxjs';
import { App } from '../app/app';
import { BootstrapData } from '../app/bootstrap/bootstrap-data';
import { FeedbackRequest } from '../app/requests/request';
import { bootstrapData } from './bootstrap-data';
import { fakeKeycloak } from './fake-keycloak';
import { requestPage } from './requests';

interface Options {
  roles?: ('user' | 'admin')[];
  settings?: Partial<BootstrapData['settings']>;
  /** Other parts of the bootstrap answer. */
  data?: Partial<BootstrapData>;
  /** Not 200: the start of the app fails. */
  bootstrapStatus?: number;
  /** The requests of the chart. */
  open?: FeedbackRequest[];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The app as main.ts starts it, opened on an address, with the bootstrap call answered.
 * Only Keycloak and the network are made up. A test that wires the parts itself would not
 * notice when the app forgets one.
 */
export class RealApp {
  readonly router = TestBed.inject(Router);
  readonly backend = TestBed.inject(HttpTestingController);

  private constructor(
    private readonly fixture: ComponentFixture<App>,
    readonly page: HTMLElement,
  ) {}

  static async open(
    url: string,
    { roles = ['user'], settings, data, bootstrapStatus = 200, open = [] }: Options = {},
  ) {
    // Before the import: Keycloak binds its methods when the configuration creates it.
    Keycloak.prototype.init = async () => true;
    const { appConfig } = await import('../app/app.config');
    localStorage.clear();
    window.scrollTo = () => undefined;
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: Keycloak, useValue: fakeKeycloak(roles) },
      ],
    });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const fixture = TestBed.createComponent(App);
    // Focus works only on elements that are in the document.
    document.body.append(fixture.nativeElement);
    const app = new RealApp(fixture, fixture.nativeElement);
    // main.ts starts the app through the router, which then listens to "back".
    app.router.setUpLocationChangeListener();
    await app.router.navigateByUrl(url);
    await app.answer(
      'GET /api/bootstrap',
      { ...bootstrapData(settings), ...data },
      bootstrapStatus,
    );
    if (app.router.url.split('?')[0] === '/')
      await app.answer('GET /api/requests', requestPage(open), 200, isChart);
    return app;
  }

  settled(): Promise<unknown> {
    return this.fixture.whenStable();
  }

  /** The texts of the page in another language, without a new load of the data. */
  async speak(language: 'en' | 'ar'): Promise<void> {
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(language));
    transloco.setActiveLang(language);
    await this.settled();
  }

  /** Waits for exactly one such call. The chart's call is not one of them. */
  async call(call: string, matches = (r: HttpRequest<unknown>) => !isChart(r)) {
    // The token arrives asynchronously, so the call leaves a moment later.
    const found = await vi.waitFor(() => {
      const calls = this.backend.match((r) => `${r.method} ${r.url}` === call && matches(r));
      if (calls.length === 0) throw new Error(`No call "${call}".`);
      return calls;
    });
    // Outside of the waiting: `match` forgets what it has found, so a second look would find
    // one call less, and a call that was sent twice would look right.
    expect(found, `calls "${call}"`).toHaveLength(1);
    return found[0];
  }

  async answer(
    call: string,
    body: object | null,
    status = 200,
    matches?: (r: HttpRequest<unknown>) => boolean,
    headers: Record<string, string> = {},
  ): Promise<TestRequest> {
    const request = await this.call(call, matches);
    request.flush(body, { status, statusText: 'x', headers });
    await this.settled();
    return request;
  }

  /** An error as the API sends it. */
  fail(
    call: string,
    status: number,
    code = 'x',
    fields: Record<string, string> = {},
    headers: Record<string, string> = {},
  ) {
    const errors = Object.entries(fields).map(([field, message]) => ({ field, message }));
    return this.answer(
      call,
      { status, code, detail: 'In English.', errors },
      status,
      undefined,
      headers,
    );
  }

  /** Gives a call that should not be there the time to leave. */
  async expectNoCall(): Promise<void> {
    await wait(20);
    this.backend.verify();
  }

  find<T extends Element = HTMLElement>(selector: string): T | null {
    return this.page.querySelector<T>(selector);
  }
  all(selector: string): HTMLElement[] {
    return [...this.page.querySelectorAll<HTMLElement>(selector)];
  }
  texts(selector: string): string[] {
    return this.all(selector).map(textOf);
  }

  /** The one button or link with this text or label. */
  control(name: string, within = ''): HTMLElement {
    const found = this.all(`${within} button, ${within} a`).filter(
      (element) => (element.getAttribute('aria-label') ?? textOf(element)) === name,
    );
    expect(found, `buttons and links "${name}"`).toHaveLength(1);
    return found[0];
  }
  /** Like a click or Enter: a button that has the focus can lose it by going away. */
  async press(name: string, within = ''): Promise<void> {
    const control = this.control(name, within);
    control.focus();
    control.click();
    await this.settled();
  }

  /** Reloads of the list and of the chart, for example after a new request. */
  async answerBoard(page = requestPage([]), open = requestPage([])): Promise<TestRequest> {
    await this.answer('GET /api/requests', open, 200, isChart);
    return this.answer('GET /api/requests', page);
  }

  /** What a user does: the value changes, then the browser tells the page. */
  async fill(selector: string, value: string, event = 'input'): Promise<void> {
    const field = this.find<HTMLInputElement>(selector);
    if (!field) throw new Error(`No field ${selector}`);
    field.value = value;
    field.dispatchEvent(new Event(event, { bubbles: true }));
    await this.settled();
  }

  /**
   * Text in a number field that is no number, for example "5-". The browser shows it to the user
   * and tells the page only this: the value is empty and `badInput` is true. jsdom knows no such text.
   */
  async fillWithNoNumber(selector: string, event = 'change'): Promise<void> {
    const field = this.find<HTMLInputElement>(selector)!;
    Object.defineProperty(field, 'validity', { value: { badInput: true }, configurable: true });
    await this.fill(selector, '', event);
    Reflect.deleteProperty(field, 'validity');
  }

  /** Presses Escape, and tells whether the page has stopped the key. */
  escape(): boolean {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  }

  get toasts(): string[] {
    return this.texts('#toasts .toast').map((text) => text.replace(/ ?Close$/, ''));
  }
  get focused(): string {
    return document.activeElement === document.body ? 'nothing' : textOf(document.activeElement);
  }
}

const isChart = (request: HttpRequest<unknown>) => request.params.get('open') === 'true';

export const textOf = (element: Element | null) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
