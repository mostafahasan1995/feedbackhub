import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  createInterceptorCondition,
  INCLUDE_BEARER_TOKEN_INTERCEPTOR_CONFIG,
  IncludeBearerTokenCondition,
  includeBearerTokenInterceptor,
  provideKeycloak,
} from 'keycloak-angular';
import { errorInterceptor } from '../api/error-interceptor';

/**
 * Signs the user in before the app starts. The tokens stay in memory, never in the browser's
 * storage: after a reload, Keycloak's own session cookie gives new ones without a question.
 */
export function provideSignIn(): EnvironmentProviders {
  return provideKeycloak({
    // A path, not an address: Keycloak is on the same origin, so the build needs no URL.
    config: { url: '/auth', realm: 'feedbackhub', clientId: 'feedbackhub-web' },
    initOptions: {
      onLoad: 'login-required',
      pkceMethod: 'S256',
      // No hidden iframe that watches for a sign-out in another tab. The next refresh notices it.
      checkLoginIframe: false,
    },
  });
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
