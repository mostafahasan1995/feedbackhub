import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import {
  createInterceptorCondition,
  INCLUDE_BEARER_TOKEN_INTERCEPTOR_CONFIG,
  IncludeBearerTokenCondition,
  includeBearerTokenInterceptor,
  provideKeycloak,
} from 'keycloak-angular';
import Keycloak from 'keycloak-js';
import { errorInterceptor } from '../api/error-interceptor';

/**
 * Signs the user in before the app starts. The tokens stay in memory, never in the browser's
 * storage: after a reload, Keycloak's own session cookie gives new ones without a question.
 */
export function provideSignIn(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideKeycloak({
      // A path, not an address: Keycloak is on the same origin, so the build needs no URL.
      config: { url: '/auth', realm: 'feedbackhub', clientId: 'feedbackhub-web' },
    }),
    provideAppInitializer(() => signInFirst(inject(Keycloak))),
  ]);
}

/**
 * The same as `onLoad: 'login-required'`, with one difference. With that option Keycloak opens its
 * sign-in page by itself also later, as soon as the session has ended, and takes away the page with
 * everything that the user has typed. Without it, the next call fails and the page says why.
 */
async function signInFirst(keycloak: Keycloak): Promise<void> {
  try {
    const signedIn = await keycloak.init({
      pkceMethod: 'S256',
      // No hidden iframe that watches for a sign-out in another tab. The next refresh notices it.
      checkLoginIframe: false,
    });
    // Leaves the page, so the app does not start.
    if (!signedIn) await keycloak.login();
  } catch (error) {
    // The app starts, and the board says that it did not load.
    console.error('The sign-in failed', error);
  }
}

/** The HTTP client. It adds the token to our own API only, and turns failures into `ApiError`. */
export function provideApiClient(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: INCLUDE_BEARER_TOKEN_INTERCEPTOR_CONFIG,
      useValue: [
        // From the first character: an address of another host never matches.
        createInterceptorCondition<IncludeBearerTokenCondition>({ urlPattern: /^\/api\// }),
      ],
    },
    provideHttpClient(withInterceptors([errorInterceptor, includeBearerTokenInterceptor])),
  ]);
}
