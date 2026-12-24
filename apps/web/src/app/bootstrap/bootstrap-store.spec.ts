import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import Keycloak from 'keycloak-js';
import { bootstrapData } from '../../testing/bootstrap-data';
import { fakeKeycloak } from '../../testing/fake-keycloak';
import { provideTestTranslations } from '../../testing/translations';
import { errorInterceptor } from '../api/error-interceptor';
import { Messages } from '../messages/messages';
import { BootstrapStore } from './bootstrap-store';

describe('BootstrapStore', () => {
  let store: BootstrapStore;
  let backend: HttpTestingController;
  let keycloak: ReturnType<typeof fakeKeycloak>;

  beforeEach(() => {
    localStorage.clear();
    keycloak = fakeKeycloak();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTestTranslations(),
        { provide: Keycloak, useValue: keycloak },
      ],
    });
    store = TestBed.inject(BootstrapStore);
    backend = TestBed.inject(HttpTestingController);
  });

  const answer = (status: number, code = 'x', detail = '') =>
    backend.expectOne('/api/bootstrap').flush({ status, code, detail }, { status, statusText: '' });

  it('is loading, then holds the answer', () => {
    expect(store.status()).toBe('loading');
    store.load();
    expect(store.status()).toBe('loading');
    backend.expectOne('/api/bootstrap').flush(bootstrapData());
    expect(store.status()).toBe('ready');
    expect(store.data()).toEqual(bootstrapData());
  });

  it('sends one request, also when it is asked twice', () => {
    store.load();
    store.load();
    backend.expectOne('/api/bootstrap').flush(bootstrapData());
    backend.verify();
  });

  it('knows a refused user and the reason', () => {
    store.load();
    answer(403, 'registration_refused', 'Only some email domains may register.');
    expect(store.status()).toBe('refused');
    expect(store.refusal()).toBe('Only some email domains may register.');
  });

  it.each([
    [403, 'forbidden'],
    [401, 'unauthorized'],
    [500, 'internal_server_error'],
  ])('shows an error for %i %s, without a second message', (status, code) => {
    store.load();
    answer(status, code);
    expect(store.status()).toBe('error');
    expect(TestBed.inject(Messages).list()).toEqual([]);
  });

  it('loads again after an error, which stays until the answer is there', () => {
    store.load();
    answer(500);
    store.retry();
    expect([store.status(), store.retrying()]).toEqual(['error', true]);
    backend.expectOne('/api/bootstrap').flush(bootstrapData());
    expect([store.status(), store.retrying()]).toEqual(['ready', false]);
  });

  it('asks nothing without a sign-in; trying again means signing in', () => {
    keycloak.authenticated = false;
    store.load();
    backend.expectNone('/api/bootstrap');
    expect(store.status()).toBe('error');
    store.retry();
    backend.expectNone('/api/bootstrap');
    expect(keycloak.login).toHaveBeenCalled();
  });

  it("applies the server's theme over the cached one", () => {
    localStorage.setItem('feedbackhub.appearance', '{"theme":"light","language":"en"}');
    document.documentElement.dataset['mode'] = 'light';
    store.load();
    backend.expectOne('/api/bootstrap').flush(bootstrapData({ 'ui.theme': 'dark' }));
    expect(document.documentElement.dataset['mode']).toBe('dark');
    expect(localStorage.getItem('feedbackhub.appearance')).toBe('{"theme":"dark","language":"en"}');
  });

  describe('refresh', () => {
    const dark = bootstrapData({ 'ui.theme': 'dark' });
    const start = () => {
      store.load();
      backend.expectOne('/api/bootstrap').flush(bootstrapData());
    };

    it('replaces the data, and never shows the loading state again', () => {
      start();
      store.refresh();
      expect(store.status()).toBe('ready');
      backend.expectOne('/api/bootstrap').flush(dark);
      expect(store.data()).toEqual(dark);
      expect(document.documentElement.dataset['mode']).toBe('dark');
    });

    it('keeps the old data when it fails, without a message', () => {
      start();
      store.refresh();
      answer(500);
      expect(store.data()).toEqual(bootstrapData());
      expect(TestBed.inject(Messages).list()).toEqual([]);
    });

    it('takes the newest of two answers', () => {
      start();
      store.refresh();
      store.refresh();
      const [old, last] = backend.match('/api/bootstrap');
      expect(old.cancelled).toBe(true);
      last.flush(dark);
      expect(store.data()).toEqual(dark);
    });

    it('sends nothing before the app has started', () => {
      store.refresh();
      backend.verify();
    });
  });
});
