import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import Keycloak from 'keycloak-js';
import { fakeKeycloak } from '../../testing/fake-keycloak';
import { provideApiClient } from './auth';

describe('provideApiClient', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideApiClient(),
        provideHttpClientTesting(),
        { provide: Keycloak, useValue: fakeKeycloak() },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  const sentTo = async (url: string) => {
    http.get(url).subscribe();
    // The token may be refreshed first, so the request leaves a moment later.
    await new Promise((resolve) => setTimeout(resolve));
    return backend.expectOne(url).request.headers.get('Authorization');
  };

  it('sends the token to the API', async () => {
    expect(await sentTo('/api/bootstrap')).toBe('Bearer test-token');
  });

  it.each([
    '/apis',
    '/auth/realms/feedbackhub/account',
    '/docs/api/x',
    'https://evil.test/api/bootstrap',
    '//evil.test/api/bootstrap',
  ])('sends no token to %s', async (url) => {
    expect(await sentTo(url)).toBeNull();
  });
});
