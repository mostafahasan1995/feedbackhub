// Node's own types are a separate package. This one property is all that the tests need of them.
declare const process: { env: Record<string, string | undefined>; platform: string };

export const windows = process.platform === 'win32';
export const ci = process.env['CI'] !== undefined;

/** The page of Mailpit, which shows every email of the stack. */
export const mailpit = process.env['MAILPIT_URL'] ?? 'http://localhost:8025';

/** A value from the root `.env` or from the environment. */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env first.`);
  return value;
}
