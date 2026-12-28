import { TestBed } from '@angular/core/testing';
import Keycloak from 'keycloak-js';
import { fakeKeycloak } from '../../testing/fake-keycloak';
import { Session } from './session';

describe('Session', () => {
  it('still knows who it was after it has ended', () => {
    const keycloak: Partial<Keycloak> = fakeKeycloak(['user', 'admin']);
    TestBed.configureTestingModule({ providers: [{ provide: Keycloak, useValue: keycloak }] });
    const session = TestBed.inject(Session);
    const who = () => [session.userId, session.name, session.isAdmin];
    const before = who();
    expect(before).toEqual(['00000000-0000-4000-8000-000000000002', 'Alice Haddad', true]);

    // What Keycloak's `clearToken()` does.
    keycloak.authenticated = false;
    delete keycloak.subject;
    delete keycloak.tokenParsed;
    keycloak.hasRealmRole = () => false;
    expect(session.signedIn).toBe(false);
    expect(who()).toEqual(before);
  });
});
