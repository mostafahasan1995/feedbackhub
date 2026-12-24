import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import Keycloak from 'keycloak-js';
import { TranslocoService } from '@jsverse/transloco';
import { bootstrapData } from '../testing/bootstrap-data';
import { fakeKeycloak } from '../testing/fake-keycloak';
import { provideTestTranslations } from '../testing/translations';
import { errorInterceptor } from './api/error-interceptor';
import { App } from './app';
import { providePageTitles } from './layout/page-title';
import { Refused } from './pages/refused';

@Component({ selector: 'app-first', template: '<h1 tabindex="-1">First</h1>' })
class First {}

@Component({ selector: 'app-second', template: '<h1 tabindex="-1">Second</h1>' })
class Second {}

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let page: HTMLElement;
  let router: Router;
  const keycloak = fakeKeycloak();

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: First, title: 'board.title' },
          { path: 'second', component: Second, title: 'admin.title' },
          { path: 'refused', component: Refused, title: 'refused.title' },
        ]),
        providePageTitles(),
        provideTestTranslations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: Keycloak, useValue: keycloak },
      ],
    });
    window.scrollTo = vi.fn();
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    // Focus works only on elements that are in the document.
    document.body.append(page);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await fixture.whenStable();
  });

  it('shows the name and the initials of the signed-in user', () => {
    expect(page.querySelector('.me')?.textContent.trim()).toBe('AH');
    expect(page.querySelector('.menu')?.textContent).toContain('Alice Haddad');
  });

  it('signs out through Keycloak and comes back to our own address', () => {
    const button = [...page.querySelectorAll<HTMLButtonElement>('.menu button')].find((b) =>
      b.textContent.includes('Sign out'),
    );
    button?.click();
    expect(keycloak.logout).toHaveBeenCalledWith({ redirectUri: `${location.origin}/` });
  });

  it('moves the focus to the content with the skip link and stays on the page', () => {
    const link = page.querySelector<HTMLAnchorElement>('a.skip');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);
    expect(document.activeElement).toBe(page.querySelector('main'));
    expect(click.defaultPrevented).toBe(true);
  });

  it('leaves the focus alone on the first page', () => {
    expect(document.activeElement).toBe(document.body);
    expect(TestBed.inject(Title).getTitle()).toBe('Board · FeedbackHub');
  });

  it('moves the focus to the heading and sets the title after a navigation', async () => {
    await router.navigateByUrl('/second');
    await fixture.whenStable();
    expect(document.activeElement?.textContent).toBe('Second');
    expect(TestBed.inject(Title).getTitle()).toBe('Admin · FeedbackHub');
  });

  it('keeps the focus when only the query changes', async () => {
    const button = page.querySelector<HTMLButtonElement>('.me');
    button?.focus();
    await router.navigateByUrl('/?page=2');
    await fixture.whenStable();
    expect(document.activeElement).toBe(button);
  });

  it('asks for the bootstrap data once and takes the display name from it', async () => {
    TestBed.inject(HttpTestingController).expectOne('/api/bootstrap').flush(bootstrapData());
    await router.navigateByUrl('/second');
    await fixture.whenStable();
    TestBed.inject(HttpTestingController).verify();
    expect(page.querySelector('.menu')?.textContent).toContain('Alice H.');
  });

  it('shows a refused user the reason and a way out, on the address they opened', async () => {
    await router.navigateByUrl('/second');
    TestBed.inject(HttpTestingController)
      .expectOne('/api/bootstrap')
      .flush(
        { status: 403, code: 'registration_refused', detail: 'The domain is not allowed.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await vi.waitFor(() => expect(page.querySelector('app-refused')).not.toBeNull());
    await fixture.whenStable();
    expect(page.querySelector('main')?.textContent).toContain('The domain is not allowed.');
    expect(page.querySelector('header')).toBeNull();
    expect(document.activeElement?.localName).toBe('h1');
    expect(location.pathname).not.toContain('refused');
    keycloak.logout.mockClear();
    page.querySelector<HTMLButtonElement>('main button')?.click();
    expect(keycloak.logout).toHaveBeenCalled();
  });

  it('changes the title with the language', async () => {
    TestBed.inject(TranslocoService).setActiveLang('ar');
    await vi.waitFor(() => expect(TestBed.inject(Title).getTitle()).toBe('اللوحة · FeedbackHub'));
  });
});
