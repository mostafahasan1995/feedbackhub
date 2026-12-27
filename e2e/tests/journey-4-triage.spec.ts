import { expect, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

test('journey 4: an admin changes the status, pins, and deletes a comment', async ({
  browser,
  page,
}) => {
  const title = `Journey four ${Date.now()}`;
  const heading = page.getByRole('heading', { level: 1 });

  // Bob writes a request and a comment, in a browser of his own.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const bob = await context.newPage();
  await signIn(bob, 'bob');
  await bob.getByRole('banner').getByRole('button', { name: 'New request' }).click();
  await bob.getByLabel('What do you need?').fill(title);
  await bob.getByLabel('Why does it matter?').fill('Written by the browser test for the admin.');
  await bob.getByText('Question', { exact: true }).last().click();
  await bob.getByRole('button', { name: 'Submit request' }).click();
  await bob.getByRole('link', { name: title }).click();
  await bob.getByLabel('Add a comment').fill('Please hurry');
  await bob.getByRole('button', { name: 'Post comment' }).click();
  await expect(bob.getByRole('article')).toContainText('Please hurry');
  await expect(bob.getByRole('heading', { name: 'Triage' })).toHaveCount(0);

  await signIn(page, 'admin', '/?sort=top');
  // The board opens with the newest requests, so there is no link "Recent".
  await page.getByRole('banner').getByRole('link', { name: 'Board', exact: true }).click();
  await page.getByRole('link', { name: title }).click();
  await expect(heading).toHaveText(title);

  const status = page.getByLabel('Status');
  await status.focus();
  await expectVisibleFocusRing(page);
  await status.selectOption('\u2068Planned\u2069');
  await expect(page.locator('.track [aria-current="step"]')).toHaveText('Planned');
  await page.getByLabel('Pin to the top').press('Space');
  await expect(page.getByText('Pinned to the top of the board')).toBeVisible();
  await expectVisibleFocusRing(page);
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Delete this comment' }).press('Enter');
  await page.getByRole('button', { name: 'Delete comment' }).press('Enter');
  await expect(page.getByText('Comment deleted')).toBeVisible();
  await expect(page.locator('#comments')).toHaveText('No comments yet');

  // Pinned: above every request that is not, in both sorts. The seed has a pinned one of its own.
  for (const sort of ['new', 'top']) {
    await page.goto(`/?sort=${sort}`);
    const row = page.getByRole('article').filter({ hasText: title });
    await expect(row).toContainText('Pinned');
    await expect(row).toContainText('Planned');
    const pinned = await page.getByRole('article').evaluateAll((rows) =>
      rows.map((element) => element.classList.contains('pin')),
    );
    expect(pinned).toEqual(pinned.toSorted((a, b) => Number(b) - Number(a)));
  }

  await page.getByRole('link', { name: title }).first().click();
  await page.getByRole('button', { name: 'Delete request' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete request' }).click();
  await expect(page.getByText('Request deleted')).toBeVisible();
  await bob.reload();
  await expect(bob.getByRole('heading', { name: 'This request is gone' })).toBeVisible();
  await context.close();
});
