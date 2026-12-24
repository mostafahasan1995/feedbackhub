import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, Matches, Max, Min, validateSync } from 'class-validator';

/** Every environment variable that the API reads. */
export class Env {
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'must be a postgresql:// address',
  })
  DATABASE_URL: string;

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
