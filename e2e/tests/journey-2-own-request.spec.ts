import { expect, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing, tabTo } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

test('journey 2: submit, find it in "My requests", edit, delete', async ({ page }) => {
  // Its own title, so that a request that an earlier run left behind does not matter.
  const title = `Journey two ${Date.now()}`;
  const heading = page.getByRole('heading', { level: 1 });
  await signIn(page, 'alice');

  await page.getByRole('banner').getByRole('button', { name: 'New request' }).click();
  const dialog = page.getByRole('dialog', { name: 'New request' });
  const name = dialog.getByLabel('What do you need?');
  await expect(name).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('At least 8 characters.')).toBeVisible();
  await expect(name).toBeFocused();
  await expectVisibleFocusRing(page);
  await expectAccessible(page);

  await page.keyboard.type(title);
  await page.keyboard.press('Tab');
  await page.keyboard.type('Written by the browser test, with <b>signs</b> of HTML.');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(dialog.getByRole('radio').first()).toBeChecked();
  await tabTo(page, 'Submit request');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Request submitted')).toBeVisible();

  await page.getByRole('button', { name: 'My requests' }).click();
  await page.getByRole('link', { name: title }).click();
  await expect(heading).toHaveText(title);
  await expect(heading).toBeFocused();
  await expect(page.getByText('with <b>signs</b> of HTML.')).toBeVisible();
  await expectAccessible(page);

  await tabTo(page, 'Edit');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Title')).toBeFocused();
  await expectAccessible(page);
  await page.getByLabel('Title').fill(`${title}, edited`);
  await page.keyboard.press('Enter');
  await expect(heading).toHaveText(`${title}, edited`);
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeFocused();

  await tabTo(page, 'Delete');
  await page.keyboard.press('Enter');
  const question = page.getByRole('dialog', { name: 'Delete this request?' });
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Request deleted')).toBeVisible();
  await expect(heading).toHaveText('What should we build next?');

  await page.getByLabel('Search requests').fill(title);
  await expect(page.getByRole('heading', { name: 'Nothing matches' })).toBeVisible();
});
