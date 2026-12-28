import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationConfig, ApplicationInitStatus } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import Keycloak from 'keycloak-js';
import { bootstrapData } from '../testing/bootstrap-data';
import { fakeKeycloak } from '../testing/fake-keycloak';
import index from '../index.html' with { loader: 'text' };
import { App } from './app';

/** The app as main.ts starts it. Only Keycloak's answer and the network are made up. */
describe('the app with its real configuration', () => {
  let fixture: ComponentFixture<App>;
  let page: HTMLElement;
  let backend: HttpTestingController;
  let router: Router;
  let appConfig: ApplicationConfig;
  const keycloak = fakeKeycloak();

  beforeAll(async () => {
    ({ appConfig } = await import('./app.config'));
  });

  beforeEach(async () => {
    localStorage.clear();
    keycloak.init.mockClear();
    keycloak.login.mockClear();
    keycloak.logout.mockClear();
    window.scrollTo = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: Keycloak, useValue: keycloak },
      ],
    });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  async function open(url = '/') {
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    document.body.append(page);
    await router.navigateByUrl(url);
    await fixture.whenStable();
  }

  /** The token interceptor is asynchronous, so the request leaves a moment later. */
  async function answer(status: number, body: object = { status, code: 'x', detail: '' }) {
    const request = await vi.waitFor(() => backend.expectOne('/api/bootstrap'));
    request.flush(body, { status, statusText: 'x' });
    await fixture.whenStable();
  }

  /** After the bootstrap answer the board asks for its list and for the chart above it. */
  async function answerWithEmptyBoard() {
    await answer(200, bootstrapData());
    for (const chart of [true, false]) {
      const call = await vi.waitFor(() =>
        backend.expectOne((r) => r.url === '/api/requests' && r.params.has('open') === chart),
      );
      call.flush({ items: [], page: 1, pageSize: 10, total: 0 });
    }
    await fixture.whenStable();
  }

  const retryButton = () => page.querySelector<HTMLButtonElement>('main .state button');
  const toasts = () => page.querySelectorAll('#toasts .toast').length;
  const heading = () => page.querySelector('main h1')?.textContent.trim();
  const refuse = () =>
    answer(403, {
      status: 403,
      code: 'registration_refused',
      detail: 'The domain is not allowed.',
    });

  it('asks Keycloak for a sign-in with PKCE before it starts', () => {
    expect(keycloak.init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ pkceMethod: 'S256' }),
    );
    // With it, Keycloak would leave the page as soon as the session has ended.
    expect(keycloak.init).not.toHaveBeenCalledWith(
      expect.objectContaining({ onLoad: expect.anything() }),
    );
    expect(keycloak.login).not.toHaveBeenCalled();
  });

  describe('the start', () => {
    const start = () => {
      TestBed.resetTestingModule().configureTestingModule({
        providers: [...appConfig.providers, { provide: Keycloak, useValue: keycloak }],
      });
      return TestBed.inject(ApplicationInitStatus);
    };

    it('goes to the sign-in page and waits there when nobody is signed in', async () => {
      keycloak.init.mockResolvedValueOnce(false);
      // The browser is leaving the page.
      keycloak.login.mockReturnValueOnce(new Promise(() => undefined));
      const status = start();
      await vi.waitFor(() => expect(keycloak.login).toHaveBeenCalledOnce());
      expect(status.done).toBe(false);
    });

    it('goes on without a sign-in when Keycloak fails, and does not try for ever', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      keycloak.init.mockRejectedValueOnce({ error: 'access_denied' });
      const status = start();
      await status.donePromise;
      expect(status.done).toBe(true);
      expect(keycloak.login).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledOnce();
      log.mockRestore();
    });
  });

  it('loads theme-init.js in the head, and lets it block', () => {
    const head = index.slice(0, index.indexOf('</head>'));
    expect(head).toContain('<script src="theme-init.js"></script>');
  });

  it('shows the loading state, with a text for screen readers in a live region', async () => {
    await open();
    expect(page.querySelectorAll('.sk').length).toBeGreaterThan(0);
    const region = page.querySelector('main [role="status"]');
    expect(region?.textContent.trim()).toBe('Loading requests');
    expect(region?.closest('[aria-busy="true"], [aria-hidden="true"]')).toBeNull();
    expect(page.querySelector('.sk')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('shows the empty state after the answer', async () => {
    await open();
    await answerWithEmptyBoard();
    expect(page.querySelector('main .state h2')?.textContent.trim()).toBe('No requests yet');
    expect(page.querySelector('.sk')).toBeNull();
    expect(retryButton()?.textContent.trim()).toBe('New request');
  });

  it('shows the error state, without a message on top of it', async () => {
    await open();
    await answer(500);
    expect(page.querySelector('main .state h2')?.textContent.trim()).toBe('The board did not load');
    expect(retryButton()?.textContent.trim()).toBe('Try again');
    expect(toasts()).toBe(0);
  });

  it('keeps "Try again" and its focus when it fails again, and says so in a message', async () => {
    await open();
    await answer(500);
    const button = retryButton();
    button?.focus();
    button?.click();
    await fixture.whenStable();
    expect(retryButton()).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button?.getAttribute('aria-disabled')).toBe('true');
    button?.click();
    await answer(500);
    backend.verify();
    expect(document.activeElement).toBe(button);
    expect(button?.hasAttribute('aria-disabled')).toBe(false);
    expect(page.querySelector('#toasts')?.textContent).toContain('Something went wrong');
  });

  it('moves the focus to the heading when "Try again" works', async () => {
    await open();
    await answer(500);
    retryButton()?.focus();
    retryButton()?.click();
    await answerWithEmptyBoard();
    expect(page.querySelector('main .state h2')?.textContent.trim()).toBe('No requests yet');
    expect(document.activeElement).toBe(page.querySelector('main h1'));
    expect(toasts()).toBe(0);
  });

  it('shows only the refusal page when "Try again" ends in a refusal', async () => {
    await open();
    await answer(500);
    retryButton()?.click();
    await refuse();
    expect(heading()).toBe('You cannot use this board');
    expect(toasts()).toBe(0);
  });

  it('leaves the focus alone when the user has moved on before "Try again" works', async () => {
    await open();
    await answer(500);
    retryButton()?.focus();
    retryButton()?.click();
    const menu = page.querySelector<HTMLButtonElement>('.me');
    menu?.focus();
    await answer(200, bootstrapData());
    expect(document.activeElement).toBe(menu);
  });

  it.each(['/', '/refused', '/nowhere', '/admin'])(
    'shows a refused user the reason and a way out on %s, and keeps the address',
    async (url) => {
      await open(url);
      await refuse();
      expect(router.url).toBe(url);
      expect(heading()).toBe('You cannot use this board');
      expect(page.querySelector('main')?.textContent).toContain('The domain is not allowed.');
      expect(page.querySelector('header')).toBeNull();
      expect(document.activeElement).toBe(page.querySelector('main h1'));
      await vi.waitFor(() =>
        expect(TestBed.inject(Title).getTitle()).toBe('You cannot use this board · FeedbackHub'),
      );
      page.querySelector<HTMLButtonElement>('main button')?.click();
      expect(keycloak.logout).toHaveBeenCalled();
    },
  );

  it('keeps the refusal page when the address changes, as with Back', async () => {
    await open('/nowhere');
    await refuse();
    await router.navigateByUrl('/');
    await fixture.whenStable();
    expect(heading()).toBe('You cannot use this board');
    expect(page.querySelector('.sk')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('You cannot use this board · FeedbackHub');
  });

  it('has no refusal page for a user who was not refused', async () => {
    await open('/refused');
    await answer(200, bootstrapData());
    expect(heading()).toBe('Page not found');
  });
});
