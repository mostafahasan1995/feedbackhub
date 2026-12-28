import { expect, type Page, test } from '@playwright/test';
import { addRequest, apiOf } from '../support/api.ts';
import { signIn } from '../support/sign-in.ts';

/** How far the row of this request is from the top of the window. */
const topOf = async (page: Page, title: string) =>
  (await page.getByRole('link', { name: title }).boundingBox())!.y;

for (const width of [1280, 360]) {
  test.describe(`at ${width} px`, () => {
    // With the animations: they run at the moment when the place comes back.
    test.use({ viewport: { width, height: 700 }, reducedMotion: 'no-preference' });

    test('Back brings the board back at the place where it was', async ({ page }) => {
      await signIn(page, 'alice', '/?sort=top');
      const rows = page.getByRole('article');
      await expect(rows).toHaveCount(10);
      const link = rows.nth(7).getByRole('link');
      const title = await link.innerText();
      await link.scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(300);
      const before = await topOf(page, title);
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);

      await link.click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.locator('#comment-new')).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBe(0);
      // The chart above the list comes last. It must not push the list away.
      await page.route('**/api/requests?*open=true*', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600));
        await route.continue();
      });
      await page.goBack();
      await expect(rows).toHaveCount(10);
      await expect(page.locator('.hero .col').first()).toBeVisible();
      await page.waitForTimeout(700);
      expect(Math.abs((await topOf(page, title)) - before)).toBeLessThanOrEqual(2);
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    });
  });
}

test('Back does not take the page away from a person who has scrolled meanwhile', async ({
  page,
}) => {
  await signIn(page, 'alice');
  const rows = page.getByRole('article');
  await rows.nth(8).getByRole('link').click();
  await expect(page.locator('#comment-new')).toBeVisible();
  let answer = () => {};
  const wait = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/requests?*', async (route) => {
    await wait;
    await route.continue();
  });
  await page.goBack();
  await expect(page.locator('.sk').first()).toBeVisible();
  await page.waitForTimeout(200);
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, -2000);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  answer();
  await expect(rows).toHaveCount(10);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('after a reload, Back still finds the place of the board, not that of the request', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await signIn(page, 'alice');
  const top = () => page.evaluate(() => Math.round(scrollY));
  await page.getByRole('article').nth(5).getByRole('link').scrollIntoViewIfNeeded();
  const before = await top();
  expect(before).toBeGreaterThan(500);
  await page.getByRole('article').nth(5).getByRole('link').click();
  await expect(page.locator('#comment-new')).toBeVisible();
  await page.reload();
  await expect(page.locator('#comment-new')).toBeVisible();
  await page.mouse.move(180, 400);
  await page.mouse.wheel(0, 250);
  await expect.poll(top).toBe(250);
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(10);
  await expect.poll(top).toBe(before);
});

test('the place is not lost when the user leaves again before the board is there', async ({
  page,
}) => {
  await signIn(page, 'alice');
  const rows = page.getByRole('article');
  const top = () => page.evaluate(() => Math.round(scrollY));
  await rows.nth(8).getByRole('link').scrollIntoViewIfNeeded();
  const before = await top();
  await rows.nth(8).getByRole('link').click();
  await expect(page.locator('#comment-new')).toBeVisible();
  let answer = () => {};
  const wait = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/requests?*', async (route) => {
    await wait;
    // The call of a page that was left is cancelled by now.
    await route.continue().catch(() => undefined);
  });
  await page.goBack();
  await expect(page.locator('.sk').first()).toBeVisible();
  await page.waitForTimeout(200);
  expect(await top()).toBeLessThan(before);
  await page.goForward();
  await expect(page.locator('#comment-new')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.sk').first()).toBeVisible();
  answer();
  await expect(rows).toHaveCount(10);
  await expect.poll(top).toBe(before);
});

test('"All requests" goes back to the last view of the board', async ({ page }) => {
  await signIn(page, 'alice', '/?sort=top&page=2');
  await page.getByRole('article').first().getByRole('link').click();
  const back = page.getByRole('link', { name: 'All requests' });
  await back.click();
  await expect(page).toHaveURL(/\/\?sort=top&page=2$/);
  await expect(page.locator('.pager [aria-current="page"]')).toHaveText('2');

  // Opened from a link in an email, there is no last view.
  await page.getByRole('article').first().getByRole('link').click();
  await page.goto(page.url());
  await back.click();
  await expect(page).toHaveURL(/^[^?#]*\/$/);
});

test('a request that was deleted in another tab says so after a vote', async ({
  page,
  request,
}) => {
  await signIn(page, 'bob');
  const api = await apiOf(page, request);
  const id = await addRequest(api, `Soon it is gone ${Date.now()}`);
  await page.goto(`/requests/${id}`);
  await expect(page.locator('#comment-new')).toBeVisible();
  await api('DELETE', `/requests/${id}`);
  await page.getByRole('button', { name: /^Upvote/ }).press('Enter');
  const heading = page.getByRole('heading', { level: 1, name: 'This request is gone' });
  await expect(heading).toBeFocused();
});
