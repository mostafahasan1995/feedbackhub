import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

/** Takes back what an earlier run may have left, and what this one has chosen. */
async function resetAll(page: Page): Promise<void> {
  const resets = page.getByRole('button', { name: /^Use the default for/ });
  await page.getByLabel('Board sorting', { exact: true }).waitFor();
  while ((await resets.count()) > 0) {
    const left = await resets.count();
    const saved = page.waitForResponse('**/api/me/settings');
    await resets.first().press('Enter');
    await saved;
    await expect(resets).toHaveCount(left - 1);
  }
}

test('journey 5: a user changes the theme and the default sort, and takes them back', async ({
  page,
}) => {
  const html = page.locator('html');
  const sort = page.getByLabel('Board sorting', { exact: true });
  const theme = page.locator('#theme-origin');

  await signIn(page, 'bob');
  await page.getByRole('button', { name: 'account menu' }).press('Enter');
  await page.getByRole('link', { name: 'Preferences' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Preferences' })).toBeFocused();
  await resetAll(page);
  await expect(theme).toHaveText('Company default');

  await page.getByRole('radio', { name: 'Dark' }).press('Space');
  await expect(html).toHaveAttribute('data-mode', 'dark');
  await expect(theme).toContainText('Yours');
  await sort.focus();
  await expectVisibleFocusRing(page);
  await sort.selectOption('Most voted');
  await expect(page.locator('#sort-origin')).toContainText('Yours');
  await expect(page.locator('#toasts')).toContainText('Saved');
  await expectAccessible(page);

  // After a reload the theme is there before the app has got anything from the API.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await expect(html).toHaveAttribute('data-mode', 'dark');
  release();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(sort).toHaveValue('top');

  // The board opens with my sort, unless the address says otherwise.
  const list = (wanted: string) =>
    page.waitForResponse((answer) => {
      const { pathname, searchParams } = new URL(answer.url());
      return pathname === '/api/requests' && searchParams.get('sort') === wanted;
    });
  let answer = list('top');
  await page.goto('/');
  await answer;
  answer = list('new');
  await page.goto('/?sort=new');
  await answer;

  await page.goto('/preferences');
  await resetAll(page);
  await page.reload();
  await expect(sort).toHaveValue('new');
  await expect(theme).toHaveText('Company default');
  await expect(html).not.toHaveAttribute('data-mode', /./);
});
