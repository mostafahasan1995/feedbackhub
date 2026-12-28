import { expect, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing, tabTo } from '../support/accessibility.ts';
import { addRequest, apiOf } from '../support/api.ts';
import { signIn } from '../support/sign-in.ts';

test('the comments come ten at a time, with the keyboard', async ({ page, request }) => {
  await signIn(page, 'bob');
  const api = await apiOf(page, request);
  const id = await addRequest(api, `Many comments ${Date.now()}`);
  try {
    for (let number = 1; number <= 25; number++) {
      await api('POST', `/requests/${id}/comments`, { body: `Comment number ${number}` });
    }
    const expected = (count: number) =>
      Array.from({ length: count }, (_, index) => `Comment number ${index + 1}`);
    const comments = page.locator('app-comments article p');
    const heading = page.locator('#comments');
    await page.goto(`/requests/${id}`);
    await expect(comments).toHaveText(expected(10));
    await expect(heading).toHaveText('25 comments');

    // A new one is there at once, while others before it are not.
    await page.getByLabel('Add a comment').fill('My new one');
    await page.getByRole('button', { name: 'Post comment' }).click();
    await expect(comments).toHaveText([...expected(10), 'My new one']);
    await expect(heading).toHaveText('26 comments');

    await heading.focus();
    await tabTo(page, 'Load more');
    await expectVisibleFocusRing(page);
    await expectAccessible(page);
    await page.keyboard.press('Enter');
    await expect(comments).toHaveText([...expected(20), 'My new one']);
    // The keyboard goes on with the first one that is new, and a screen reader says how many.
    const focused = page.locator('app-comments article:focus');
    await expect(focused).toContainText('Comment number 11');
    await expect(focused).toBeInViewport();
    await expectVisibleFocusRing(page);
    await expect(page.locator('app-comments [role=status]')).toHaveText('Comments shown: 21 of 26');

    // An error leaves everything on the screen.
    await page.route('**/comments?*', (route) => route.abort());
    await tabTo(page, 'Load more');
    await page.keyboard.press('Enter');
    await expect(page.locator('app-comments [role=status]')).toContainText('No connection.');
    await expect(comments).toHaveCount(21);
    await expect(page.getByRole('button', { name: 'Load more' })).toBeFocused();
    await expectAccessible(page);

    await page.unroute('**/comments?*');
    await page.keyboard.press('Enter');
    await expect(comments).toHaveText([...expected(25), 'My new one']);
    await expect(focused).toContainText('Comment number 21');
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    await expect(heading).toHaveText('26 comments');
  } finally {
    await api('DELETE', `/requests/${id}`);
  }
});
