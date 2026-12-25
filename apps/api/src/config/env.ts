import { plainToInstance, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsUrl,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

/** Like class-validator's own check, but "localhost" and "keycloak" are fine. */
const IsAddress = () =>
  IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
    },
    { message: 'must be an http:// or https:// address' },
  );

/** Every environment variable that the API reads. */
export class Env {
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'must be a postgresql:// address',
  })
  DATABASE_URL: string;

  /** The public address. Compared as text with "iss" in every token. */
  @IsAddress()
  OIDC_ISSUER: string;

  /** Where this process loads the keys. Usually an internal address. */
  @IsAddress()
  OIDC_JWKS_URI: string;

  @IsNotEmpty({ message: 'must not be empty' })
  OIDC_AUDIENCE: string;

  /** The address in the browser, for the links in emails. */
  @Matches(/^https?:\/\/[^/]+$/, {
    message: 'must be an http address without a slash at the end',
  })
  PUBLIC_URL: string;

  @IsNotEmpty({ message: 'must not be empty' })
  SMTP_HOST: string;

  @Type(() => Number)
  @IsInt({ message: 'must be a port number' })
  @Min(1, { message: 'must be a port number' })
  @Max(65535, { message: 'must be a port number' })
  SMTP_PORT: number;

  @IsEmail(
    { allow_display_name: true, require_tld: false },
    { message: 'must be "Name <address>" or an address' },
  )
  MAIL_FROM: string;

  /** The admin API of our realm. Only for deleting an account. Usually an internal address. */
  @Matches(/^https?:\/\/.+\/admin\/realms\/[^/]+$/, {
    message: 'must be an http address that ends in /admin/realms/<realm>',
  })
  KEYCLOAK_ADMIN_URL: string;

  @IsNotEmpty({ message: 'must not be empty' })
  KEYCLOAK_ADMIN_CLIENT_ID: string;

  @IsNotEmpty({ message: 'must not be empty' })
  KEYCLOAK_ADMIN_CLIENT_SECRET: string;

  @Type(() => Number)
  @IsInt({ message: 'must be a port number' })
  @Min(1, { message: 'must be a port number' })
  @Max(65535, { message: 'must be a port number' })
  PORT: number = 3000;

  @IsIn(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  LOG_LEVEL: string = 'info';
}

/** Stops the start when a key is missing or wrong. Names the keys, never the values. */
export function validateEnv(values: Record<string, unknown>): Env {
  const env = plainToInstance(Env, values, { exposeDefaultValues: true });
  const errors = validateSync(env);
  if (errors.length > 0) {
    const lines = errors.map(({ property, constraints }) => {
      const reasons = new Set(Object.values(constraints ?? {}));
      return `- ${property}: ${[...reasons].join(', ')}`;
    });
    throw new Error(`Wrong environment:\n${lines.join('\n')}`);
  }
  return env;
}
