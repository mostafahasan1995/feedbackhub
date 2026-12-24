import { expect, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing, tabTo } from '../support/accessibility.ts';
import { fillInLogin, signIn } from '../support/sign-in.ts';

test('journey 0: sign in, see the shell, sign out', async ({ page }) => {
  const toKeycloak = page.waitForRequest(/\/protocol\/openid-connect\/auth\?/);
  await page.goto('/');

  // Signed out: Keycloak asks, and the app uses the code flow with PKCE.
  const asked = new URL((await toKeycloak).url()).searchParams;
  expect(asked.get('response_type')).toBe('code');
  expect(asked.get('code_challenge_method')).toBe('S256');
  expect(asked.get('code_challenge')).toBeTruthy();

  const bootstrap = page.waitForResponse('**/api/bootstrap');
  await fillInLogin(page, 'alice');

  // The API accepts the token.
  expect((await bootstrap).status()).toBe(200);
  // The texts of the built app arrived. A missing one would show its key, "board.heading".
  await expect(
    page.getByRole('heading', { level: 1, name: 'What should we build next?' }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expectAccessible(page);

  // The account menu, with the keyboard only.
  await tabTo(page, 'AH, account menu');
  await page.keyboard.press('Enter');
  await expect(page.locator('#menu')).toContainText('Alice Haddad');
  await expectAccessible(page);
  await tabTo(page, 'Sign out');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  const password = page.getByRole('textbox', { name: 'Password' });
  await expect(password).toBeVisible();

  // Really signed out: the app asks for the password again.
  await page.goto('/');
  await expect(password).toBeVisible();
});

test('a message can be closed with the keyboard', async ({ page }) => {
  // The real API gives no error on demand, so this answer is made up.
  await page.route('**/api/bootstrap', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, title: 'x', detail: 'x', code: 'internal_server_error' }),
    }),
  );
  await signIn(page, 'alice');
  await tabTo(page, 'Try again');
  await page.keyboard.press('Enter');

  const message = page.getByRole('status').filter({ hasText: 'Something went wrong on our side.' });
  await expect(message).toBeVisible();
  await tabTo(page, 'Close');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  // The message goes by itself after 4.2 seconds. This is sooner.
  await expect(message).toBeHidden({ timeout: 1000 });
});
