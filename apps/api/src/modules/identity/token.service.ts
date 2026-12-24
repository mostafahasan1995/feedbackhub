import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { type Role, roles } from '../../common/auth/index.js';
import type { Env } from '../../config/env.js';

/** The claims that the API relies on, after the check. */
export interface TokenClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | undefined;
  roles: Role[];
}

export class InvalidTokenException extends UnauthorizedException {
  constructor() {
    super('A valid access token is required.');
  }
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);
  private readonly issuer: string;
  private readonly audience: string;
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: ConfigService<Env, true>) {
    this.issuer = config.get('OIDC_ISSUER', { infer: true });
    this.audience = config.get('OIDC_AUDIENCE', { infer: true });
    // Loads the keys on first use, keeps them, and loads again when it meets an unknown key id.
    this.keys = createRemoteJWKSet(
      new URL(config.get('OIDC_JWKS_URI', { infer: true })),
    );
  }

  /** Checks signature, algorithm, issuer, audience and expiry. */
  async verify(token: string): Promise<TokenClaims> {
    const payload = await this.verifiedPayload(token);
    const { sub, email, name } = payload;
    if (!isUUID(sub) || typeof email !== 'string' || !email.includes('@')) {
      throw new InvalidTokenException();
    }
    return {
      sub: sub as string,
      email,
      emailVerified: payload.email_verified === true,
      name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
      roles: readRoles(payload.realm_access),
    };
  }

  private async verifiedPayload(token: string) {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        algorithms: ['RS256'],
        issuer: this.issuer,
        audience: this.audience,
        // jose checks the expiry only when the token has one.
        requiredClaims: ['exp'],
      });
      return payload;
    } catch (error) {
      if (isKeyServerProblem(error)) {
        this.logger.error(error);
        throw new ServiceUnavailableException(
          'The sign-in service does not answer.',
        );
      }
      this.logger.debug(`Token refused: ${(error as errors.JOSEError).code}`);
      throw new InvalidTokenException();
    }
  }
}

/** The keys could not be loaded, so nothing is known about the token. */
function isKeyServerProblem(error: unknown): boolean {
  return (
    !(error instanceof errors.JOSEError) ||
    error instanceof errors.JWKSTimeout ||
    error instanceof errors.JWKSInvalid ||
    // The plain class: an answer that is not 200 or not JSON.
    error.code === errors.JOSEError.code
  );
}

function readRoles(realmAccess: unknown): Role[] {
  const names = (realmAccess as { roles?: unknown } | undefined)?.roles;
  return Array.isArray(names)
    ? roles.filter((role) => names.includes(role))
    : [];
}
