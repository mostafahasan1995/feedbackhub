import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';

/** For both calls together. A transaction of the database waits for them. */
const PATIENCE = 5000;

/**
 * Keycloak's admin API. It signs in as the service account of our own client, with that client's
 * secret and without a user. The account may manage users and nothing else.
 */
@Injectable()
export class IdentityAdmin {
  private readonly users: string;
  private readonly token: string;
  private readonly credentials: URLSearchParams;

  constructor(config: ConfigService<Env, true>) {
    const realm = config.get('KEYCLOAK_ADMIN_URL', { infer: true });
    this.users = `${realm}/users`;
    this.token = `${realm.replace(/\/admin(?=\/realms\/[^/]+$)/, '')}/protocol/openid-connect/token`;
    this.credentials = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: config.get('KEYCLOAK_ADMIN_CLIENT_ID', { infer: true }),
      client_secret: config.get('KEYCLOAK_ADMIN_CLIENT_SECRET', {
        infer: true,
      }),
    });
  }

  /** The user cannot sign in again after this, and every session ends. */
  async deleteUser(id: string): Promise<void> {
    const signal = AbortSignal.timeout(PATIENCE);
    // A new token each time: an account is deleted too rarely to keep one.
    const signIn = await fetch(this.token, {
      method: 'POST',
      body: this.credentials,
      signal,
    });
    if (!signIn.ok) throw refused('the sign-in', signIn);
    const { access_token: token } = (await signIn.json()) as {
      access_token?: string;
    };
    if (!token) throw new Error('Keycloak sent no token.');

    const answer = await fetch(`${this.users}/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    await answer.body?.cancel();
    // 404: somebody, or an earlier try, has deleted the user already.
    if (!answer.ok && answer.status !== 404) {
      throw refused('the deletion', answer);
    }
  }
}

const refused = (what: string, { status }: Response) =>
  new Error(`Keycloak refused ${what}: ${status}`);
