import { expect, type Page, test } from '@playwright/test';
import { fillInLogin, signIn } from '../support/sign-in.ts';

/**
 * The session ends in Keycloak, by a sign-out in another tab. This page notices it when its
 * token is old, so its clock moves on by ten minutes.
 */
async function endSession(page: Page): Promise<void> {
  const other = await page.context().newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'account menu' }).click();
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(other.getByRole('textbox', { name: 'Password' })).toBeVisible();
  await other.close();
  await page.clock.fastForward('10:00');
}

test('a comment that was typed in an ended session is still there', async ({ page }) => {
  await page.clock.install();
  await signIn(page, 'bob', '/?q=Printing+cuts');
  await page.getByRole('article').first().getByRole('link').click();
  const field = page.getByLabel('Add a comment');
  await field.fill('Ten minutes of careful writing');
  await endSession(page);

  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.locator('#toasts')).toContainText('Your session has ended');
  await expect(field).toHaveValue('Ten minutes of careful writing');
  // The second try is no different: no call without an answer, no jump to another page.
  // Its answer is waited for: the button alone may not be busy yet, right after the click.
  const answer = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/comments'),
  );
  await page.getByRole('button', { name: 'Post comment' }).click();
  expect((await answer).status()).toBe(401);
  await expect(page.getByRole('button', { name: 'Post comment' })).not.toHaveClass(/busy/);
  await expect(field).toHaveValue('Ten minutes of careful writing');

  // The message asks the user to do something, so it does not go away by itself.
  // Others close after 4.2 seconds. Less than the 30 seconds after which a call is given up.
  await page.clock.fastForward('00:10');
  await expect(page.locator('#toasts')).toContainText('Your session has ended');
  await page.locator('.toast').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.toast')).toHaveCount(0);

  // A reload asks for the password and comes back to the same page.
  const { pathname } = new URL(page.url());
  await page.reload();
  await fillInLogin(page, 'bob');
  await expect(field).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(pathname);
});

test('a new request that was typed in an ended session is still there', async ({ page }) => {
  await page.clock.install();
  await signIn(page, 'bob');
  await page.locator('header').getByRole('button', { name: 'New request' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('What do you need?').fill('Archive old expense reports');
  await form.getByLabel('Why does it matter?').fill('Ten minutes of careful writing.');
  await form.getByText('Question', { exact: true }).click();
  await endSession(page);

  await form.getByRole('button', { name: 'Submit request' }).click();
  await expect(form.getByRole('alert')).toContainText('Your session has ended');
  await expect(form.getByLabel('What do you need?')).toHaveValue('Archive old expense reports');
  await expect(form.getByLabel('Why does it matter?')).toHaveValue('Ten minutes of careful writing.');
});

test('"Try again" on the board signs in again after the session has ended', async ({ page }) => {
  await page.clock.install();
  await signIn(page, 'bob', '/?sort=top');
  await expect(page.getByRole('article')).toHaveCount(10);
  await endSession(page);

  await page.getByRole('button', { name: 'Page 2' }).click();
  await expect(page.locator('#toasts')).toContainText('Your session has ended');
  await expect(page.getByRole('heading', { name: 'The board did not load' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await fillInLogin(page, 'bob');
  await expect(page.locator('.pager [aria-current="page"]')).toHaveText('2');
  await expect(page).toHaveURL(/\?sort=top&page=2$/);
});
