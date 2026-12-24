import { inject, Service } from '@angular/core';
import Keycloak from 'keycloak-js';

/** The signed-in user, as the token describes them. */
@Service()
export class Session {
  private readonly keycloak = inject(Keycloak);

  /** False when Keycloak could not be reached at the start. */
  get signedIn(): boolean {
    return this.keycloak.authenticated;
  }

  get userId(): string {
    return this.keycloak.subject ?? '';
  }

  get name(): string {
    return this.keycloak.tokenParsed?.['name'] ?? '';
  }

  /** Decides only what the screen shows. The API checks the role again on every request. */
  get isAdmin(): boolean {
    return this.keycloak.hasRealmRole('admin');
  }

  signIn(): void {
    void this.keycloak.login();
  }

  /** Ends the session in Keycloak. The app needs a sign-in, so `/` leads to the login page. */
  signOut(): void {
    void this.keycloak.logout({ redirectUri: `${location.origin}/` });
  }
}
