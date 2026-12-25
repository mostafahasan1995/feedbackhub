import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

const similar = (page: Page) => page.getByRole('checkbox', { name: 'Duplicate suggestions' });

test('journey 6: an admin switches the similar requests off and on, and mistypes a progress', async ({
  browser,
  page,
}) => {
  await signIn(page, 'admin', '/admin/settings');
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const alice = await context.newPage();
  await signIn(alice, 'alice');

  const setFlag = async (on: boolean) => {
    if ((await similar(page).isChecked()) === on) return;
    const saved = page.waitForResponse('**/api/admin/settings');
    await similar(page).press('Space');
    expect((await saved).ok()).toBe(true);
  };
  /** Alice loads the page again and writes a title that the demo data has something like. */
  const writeTitle = async () => {
    await alice.reload();
    await alice.getByRole('banner').getByRole('button', { name: 'New request' }).click();
    await alice.getByLabel('What do you need?').fill('dark mode');
  };
  const box = alice.getByText('Someone may have asked already');

  try {
    await setFlag(true);
    await writeTitle();
    await expect(box).toBeVisible();

    await setFlag(false);
    let calls = 0;
    alice.on('request', (request) => {
      if (request.url().includes('/requests/similar')) calls += 1;
    });
    await writeTitle();
    // Longer than the app waits after the last letter.
    await alice.waitForTimeout(1000);
    await expect(box).toHaveCount(0);
    expect(calls).toBe(0);

    await setFlag(true);
    await writeTitle();
    await expect(box).toBeVisible();
    expect(calls).toBe(1);
  } finally {
    await setFlag(true);
    await context.close();
  }

  await page.goto('/admin/lists');
  // The line between the two lists.
  await expect(page.getByRole('region', { name: 'Statuses' })).toHaveCSS('border-top-width', '1px');

  // The browser gives the page an empty value for "5-", and empty means "closed without work".
  const progress = page.getByLabel('Progress of Planned in percent', { exact: true });
  const before = await progress.inputValue();
  let changes = 0;
  page.on('request', (request) => {
    if (request.method() === 'PATCH') changes += 1;
  });
  await progress.press('Control+a');
  await progress.pressSequentially('5-');
  await progress.press('Enter');
  await expect(page.getByText('Use 0 to 100, or nothing.')).toBeVisible();
  await page.reload();
  // In an empty field the browser sees no change at all.
  const empty = page.getByLabel('Progress of Declined in percent', { exact: true });
  await expect(empty).toHaveValue('');
  await empty.pressSequentially('5-');
  await empty.press('Tab');
  await expect(page.getByText('Use 0 to 100, or nothing.')).toBeVisible();
  await page.reload();
  await expect(progress).toHaveValue(before);
  expect(changes).toBe(0);
});

test('the admin pages have no accessibility faults', async ({ page }) => {
  await signIn(page, 'admin', '/triage');
  await expect(page.getByRole('heading', { name: 'Comments waiting for approval' })).toBeVisible();
  await expectAccessible(page);
  const pages: [string, ReturnType<Page['getByRole']>][] = [
    ['/admin/lists', page.getByRole('region', { name: 'Statuses' })],
    ['/admin/settings', similar(page)],
    ['/admin/invitations', page.getByRole('button', { name: 'Invite' })],
  ];
  for (const [address, ready] of pages) {
    await page.goto(address);
    await expect(ready).toBeVisible();
    await expectAccessible(page);
  }
});
