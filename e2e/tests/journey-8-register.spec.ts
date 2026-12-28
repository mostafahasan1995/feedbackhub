import { expect, test } from '@playwright/test';
import { choosePassword, newPerson, register } from '../support/registration.ts';

test('journey 8: register from the app, confirm the email, land on the board', async ({
  page,
  request,
}) => {
  const person = newPerson();
  // Nobody is signed in, so the app itself leads to the sign-in page.
  await page.goto('/');
  await register(page, request, person);
  await choosePassword(page, person.password);

  await expect(page).toHaveURL(/^[^?#]*\/$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'What should we build next?' }),
  ).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.getByRole('button', { name: 'JS, account menu' }).click();
  await expect(page.locator('#menu')).toContainText('Journey Seven');

  // A user like every other: the API knows them, and they can vote.
  const vote = page.getByRole('article').first().getByRole('button', { name: /^Upvote/ });
  await page.keyboard.press('Escape');
  const saved = page.waitForResponse((response) => response.url().endsWith('/vote'));
  await vote.click();
  expect((await saved).status()).toBe(200);
  await expect(vote).toHaveAttribute('aria-pressed', 'true');

  // Takes the account away again: it would stay in the demo data with its vote.
  await page.goto('/preferences');
  await page.getByLabel(/DELETE/).fill('DELETE');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('link', { name: 'Register' })).toBeVisible();
});
