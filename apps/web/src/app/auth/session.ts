import { inject, Service } from '@angular/core';
import Keycloak from 'keycloak-js';

/** The signed-in user, as the token describes them. */
@Service()
export class Session {
  private readonly keycloak = inject(Keycloak);

  /** False when Keycloak could not be reached at the start, and when the session has ended. */
  get signedIn(): boolean {
    return this.keycloak.authenticated;
  }

  // Read once. When the session ends, Keycloak forgets who it was, and the page must stay as it is.
  readonly userId: string = this.keycloak.subject ?? '';
  readonly name: string = this.keycloak.tokenParsed?.['name'] ?? '';
  /** Decides only what the screen shows. The API checks the role again on every request. */
  readonly isAdmin: boolean = this.keycloak.hasRealmRole('admin');

  signIn(): void {
    void this.keycloak.login();
  }

  /** Ends the session in Keycloak. The app needs a sign-in, so `/` leads to the login page. */
  signOut(): void {
    void this.keycloak.logout({ redirectUri: `${location.origin}/` });
  }
}
