import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing, tabTo } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

/** What the board shows, read from the screen. */
async function view(page: Page) {
  return {
    address: new URL(page.url()).search,
    pressed: await page.locator('.rail [aria-pressed="true"]').allInnerTexts(),
    search: await page.getByLabel('Search requests').inputValue(),
    sort: await page.getByLabel('Sort by').inputValue(),
    page: await page.locator('.pager [aria-current="page"]').innerText(),
    titles: await page.getByRole('article').getByRole('heading').allInnerTexts(),
  };
}

test('journey 1: filter, search, go to page 2, reload', async ({ page }) => {
  // Five rows on a page, so that the demo data has a second page for a filter with a search.
  await signIn(page, 'alice', '/?pageSize=5');
  const rows = page.getByRole('article');
  await expect(rows).toHaveCount(5);
  await expectAccessible(page);

  // A chosen filter has other colours than the rest.
  await page.getByRole('button', { name: 'Planned' }).click();
  await expect(rows).toHaveCount(4);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Any status' }).click();
  await expect(rows).toHaveCount(5);

  await tabTo(page, 'Feature');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  await expect(rows.first()).toContainText('Feature');
  await expect(page).toHaveURL(/category=/);

  await page.getByLabel('Sort by').selectOption('Most voted');
  await expect(page).toHaveURL(/sort=top/);

  // The shortcut works outside a field.
  await page.getByRole('heading', { level: 1 }).focus();
  await page.keyboard.press('/');
  await expect(page.getByLabel('Search requests')).toBeFocused();
  await expectVisibleFocusRing(page);
  await page.keyboard.type('the');
  await expect(page).toHaveURL(/q=the/);
  await expect(rows.locator('mark').first()).toHaveText(/^the$/i);

  await tabTo(page, 'Page 2');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.pager [aria-current="page"]')).toHaveText('2');
  await expect(rows).not.toHaveCount(0);

  const before = await view(page);
  expect(before).toMatchObject({
    pressed: ['Everyone', 'Any status', 'Feature'],
    search: 'the',
    sort: 'top',
    page: '2',
  });
  await page.reload();
  await expect(rows).toHaveCount(before.titles.length);
  expect(await view(page)).toEqual(before);
});

test('the board explains an address that the API refuses', async ({ page }) => {
  await signIn(page, 'alice', '/?pageSize=1000');
  await expect(page.getByRole('heading', { name: 'This address does not work' })).toBeVisible();
  await expectAccessible(page);
  await tabTo(page, 'Show all requests');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('article')).toHaveCount(10);
  await expect(page.getByRole('heading', { name: 'Requests', exact: true })).toBeFocused();
});

test('without the number of open requests, the button keeps its distance from the heading', async ({
  page,
}) => {
  await page.route('**/api/requests?*', (route) => route.fulfill({ status: 500 }));
  await signIn(page, 'alice');
  await expect(page.getByRole('heading', { name: 'The board did not load' })).toBeVisible();
  const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
  const button = await page
    .getByRole('main')
    .getByRole('button', { name: 'New request' })
    .first()
    .boundingBox();
  expect(button!.y - (heading!.y + heading!.height)).toBeGreaterThanOrEqual(14);
});
