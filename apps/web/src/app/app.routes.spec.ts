import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import Keycloak from 'keycloak-js';
import { fakeKeycloak } from '../testing/fake-keycloak';
import { provideTestTranslations } from '../testing/translations';
import { routes } from './app.routes';

async function open(url: string, roles: string[]) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTestTranslations(),
      { provide: Keycloak, useValue: fakeKeycloak(roles) },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  await harness.fixture.whenStable();
  return {
    heading: harness.routeNativeElement?.querySelector('h1')?.textContent.trim(),
    url: TestBed.inject(Router).url,
  };
}

describe('routes', () => {
  it.each(['/admin', '/admin/lists', '/admin/settings', '/nowhere/x'])(
    'show "not found" to a user on %s and keep the address',
    async (url) => {
      expect(await open(url, ['user'])).toEqual({ heading: 'Page not found', url });
    },
  );

  it('let an admin in', async () => {
    expect(await open('/admin', ['user', 'admin'])).toEqual({
      heading: 'Admin',
      url: '/admin/lists',
    });
  });

  it('show "not found" to an admin on a page that the admin area does not have', async () => {
    expect((await open('/admin/x', ['user', 'admin'])).heading).toBe('Page not found');
  });
});
