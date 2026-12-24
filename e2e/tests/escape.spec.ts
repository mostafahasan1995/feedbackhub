import { expect, test, type Page } from '@playwright/test';
import { signIn } from '../support/sign-in.ts';

/** Keeps one kind of call waiting. The function that comes back lets it fail. */
async function hold(page: Page, method: string): Promise<() => void> {
  let fail = () => {};
  const failed = new Promise<void>((resolve) => (fail = resolve));
  await page.route(/\/api\/requests/, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    await failed;
    await route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      body: '{"status":503,"code":"unavailable"}',
    });
  });
  return fail;
}

/** The browser lets a page refuse the first Escape only, so one press proves nothing. */
async function pressEscape(page: Page): Promise<void> {
  for (let presses = 0; presses < 4; presses++) await page.keyboard.press('Escape');
}

test('Escape does not throw away a request that is being submitted', async ({ page }) => {
  await signIn(page, 'alice');
  const fail = await hold(page, 'POST');
  await page.getByRole('banner').getByRole('button', { name: 'New request' }).click();
  const dialog = page.getByRole('dialog', { name: 'New request' });
  await dialog.getByLabel('What do you need?').fill('Escape must not lose this');
  await dialog.getByLabel('Why does it matter?').fill('It took ten minutes to write this text.');
  await dialog.getByText('Question', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Submit request' }).click();
  // At once, before the page has drawn that it is busy.
  await pressEscape(page);
  await expect(dialog.getByRole('button', { name: 'Submit request' })).toBeDisabled();
  // A click on the dark area takes the focus out of the dialog.
  await page.mouse.click(5, 5);
  await pressEscape(page);
  await expect(dialog).toBeVisible();
  fail();
  await expect(dialog.getByRole('alert')).toContainText('Something went wrong');
  await expect(dialog.getByLabel('What do you need?')).toHaveValue('Escape must not lose this');
  await pressEscape(page);
  await expect(dialog).toBeHidden();
});

test('Escape does not hide a delete that is running', async ({ page }) => {
  await signIn(page, 'admin', '/?q=Printing+cuts');
  const fail = await hold(page, 'DELETE');
  await page.getByRole('article').getByRole('link').click();
  await page.getByRole('button', { name: 'Delete request' }).click();
  const question = page.getByRole('dialog');
  await question.getByRole('button', { name: 'Delete request' }).click();
  // At once, before the page has drawn that it is busy.
  await pressEscape(page);
  await expect(question).toBeVisible();
  fail();
  await expect(question).toBeHidden();
  await expect(page.getByText('Something went wrong')).toBeVisible();
});
