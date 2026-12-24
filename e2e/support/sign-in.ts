import type { Page } from '@playwright/test';
import { env } from './env.ts';

/** The seed users. Their passwords are in `.env`. */
export type SeedUser = 'admin' | 'alice' | 'bob';

/** Fills in Keycloak's login page, which must be open, and waits until the app is there. */
export async function fillInLogin(page: Page, user: SeedUser): Promise<void> {
  await page.getByLabel(/email/i).fill(`${user}@feedbackhub.test`);
  await page
    .getByRole('textbox', { name: 'Password' })
    .fill(env(user === 'admin' ? 'SEED_ADMIN_PASSWORD' : 'SEED_USER_PASSWORD'));
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'account menu' }).waitFor();
}

/** Opens a page of the app as this user, through the real Keycloak. */
export async function signIn(page: Page, user: SeedUser, path = '/'): Promise<void> {
  await page.goto(path);
  await fillInLogin(page, user);
}
