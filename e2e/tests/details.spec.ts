import { expect, type Locator, type Page, test } from '@playwright/test';
import { expectAccessible } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

/** The pointer changes how the element looks, keeps its text readable, and moves nothing. */
async function expectHover(page: Page, element: Locator, property: string): Promise<void> {
  const look = () =>
    element.evaluate((shown, name) => getComputedStyle(shown).getPropertyValue(name), property);
  await element.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const before = await look();
  const place = await element.boundingBox();
  await element.hover();
  expect(await look(), `${property} under the pointer`).not.toBe(before);
  expect(await element.boundingBox()).toEqual(place);
  await expectAccessible(page);
}

test('what can be pressed answers to the pointer', async ({ page }) => {
  test.slow();
  await signIn(page, 'admin');
  await expectHover(page, page.locator('.item.pin').first(), 'box-shadow');
  const column = page.locator('.col').first();
  await expect(column).toHaveClass(/mine/);
  await expectHover(page, column, 'background-color');
  // The seed's admin has voted for all five columns. One without the vote has another colour.
  const vote = page.getByRole('button', { name: /^Upvote: / }).first();
  const press = async () => {
    const saved = page.waitForResponse(
      (response) => response.url().endsWith('/vote') && response.ok(),
    );
    await vote.press('Enter');
    await saved;
  };
  await press();
  try {
    await expect(column).not.toHaveClass(/mine/);
    await expectHover(page, column, 'background-color');
  } finally {
    await press();
  }

  await page.getByRole('banner').getByRole('button', { name: 'New request' }).click();
  const choice = page.getByRole('dialog').locator('label', { hasText: 'Question' });
  await expectHover(page, choice, 'background-color');
  await page.keyboard.press('Escape');

  await page.goto('/admin/settings');
  const tabs = page.getByRole('navigation', { name: 'Admin sections' });
  await expectHover(page, tabs.getByRole('link', { name: 'Invitations' }), 'color');
  await expectHover(page, page.locator('label', { hasText: 'Invited people only' }), 'box-shadow');

  // Below 960 px the filters are a row, and each has a background already.
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto('/');
  await expectHover(page, page.getByRole('button', { name: 'Planned' }), 'background-color');
});

test('at 360 px a row of links shows that it goes on, and the menu leaves the links in sight', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page, 'admin', '/admin/lists');
  const tabs = page.getByRole('navigation', { name: 'Admin sections' });
  await expect(tabs).toBeVisible();
  const scrollTo = (left: number) => tabs.evaluate((row, to) => row.scrollTo(to, 0), left);
  const mask = () => tabs.evaluate((row) => getComputedStyle(row).maskImage);

  await expect(tabs).toHaveAttribute('data-cut', 'end');
  expect(await mask()).toMatch(
    /^linear-gradient\(to right, rgb\(0, 0, 0\).*, rgba\(0, 0, 0, 0\)\)$/,
  );
  await scrollTo(40);
  await expect(tabs).toHaveAttribute('data-cut', 'start end');
  await scrollTo(1000);
  await expect(tabs).toHaveAttribute('data-cut', 'start');
  // From right to left it is the other way round.
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  await scrollTo(0);
  await expect(tabs).toHaveAttribute('data-cut', 'end');
  expect(await mask()).toMatch(
    /^linear-gradient\(to left, rgb\(0, 0, 0\).*, rgba\(0, 0, 0, 0\)\)$/,
  );
  await page.evaluate(() => (document.documentElement.dir = 'ltr'));

  // With the keyboard, there and back: the tab with the focus is never in the fade.
  const hidden = () =>
    tabs.evaluate(async (row) => {
      for (const _ of [1, 2]) await new Promise(requestAnimationFrame);
      const focused = document.activeElement!.getBoundingClientRect();
      const { left, right } = row.getBoundingClientRect();
      const fades = (row.dataset['cut'] ?? '').split(' ');
      const [onTheLeft, onTheRight] =
        getComputedStyle(row).direction === 'ltr' ? ['start', 'end'] : ['end', 'start'];
      return Math.max(
        left + (fades.includes(onTheLeft) ? 44 : 0) - focused.left,
        focused.right - right + (fades.includes(onTheRight) ? 44 : 0),
      );
    });
  const names = ['Categories and statuses', 'Rules and features', 'Invitations'];
  for (const direction of ['ltr', 'rtl']) {
    await page.evaluate((dir) => (document.documentElement.dir = dir), direction);
    await tabs.getByRole('link', { name: names[0] }).focus();
    for (const [key, name] of [
      ['Tab', names[1]],
      ['Tab', names[2]],
      ['Shift+Tab', names[1]],
      ['Shift+Tab', names[0]],
    ]) {
      await page.keyboard.press(key);
      await expect(tabs.getByRole('link', { name })).toBeFocused();
      expect(
        await hidden(),
        `${direction}, ${key} to "${name}": px in the fade`,
      ).toBeLessThanOrEqual(1);
    }
  }
  await page.evaluate(() => (document.documentElement.dir = 'ltr'));

  // With the pointer the row stays where it is, or the click would miss the half visible tab.
  await page.goto('/admin/lists');
  await expect(tabs).toHaveAttribute('data-cut', 'end');
  const visible = (await tabs.boundingBox())!;
  await page.mouse.click(visible.x + visible.width - 10, visible.y + visible.height / 2);
  await expect(tabs.getByRole('link', { name: names[1] })).toHaveAttribute('aria-current', 'page');

  // With enough room nothing is cut.
  await page.setViewportSize({ width: 1280, height: 740 });
  await expect(tabs).toHaveAttribute('data-cut', '');
  expect(await mask()).toBe('none');
  await page.setViewportSize({ width: 360, height: 740 });

  const links = page.getByRole('navigation', { name: 'Main' });
  const menu = page.locator('#menu');
  for (const path of ['/', '/triage', '/admin/lists', '/admin/settings', '/admin/invitations']) {
    await page.goto(path);
    await expect(links.getByRole('link', { name: 'Admin' })).toBeVisible();
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360);
  }

  await page.getByRole('button', { name: 'account menu' }).press('Enter');
  await expect(menu).toBeVisible();
  const row = (await links.boundingBox())!;
  const box = (await menu.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(row.y + row.height - 5);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await expectAccessible(page);
  // A link of the header can be pressed while the menu is open.
  await links.getByRole('link', { name: 'Board' }).click();
  await expect(page).toHaveURL('/');
  await expect(menu).toBeHidden();
});

test('"Recent" is the current page when it is open, and is there only when it helps', async ({
  page,
}) => {
  await signIn(page, 'admin', '/preferences');
  const links = page.getByRole('navigation', { name: 'Main' });
  const recent = links.getByRole('link', { name: 'Recent' });
  const board = links.getByRole('link', { name: 'Board' });
  const sort = page.getByLabel('Board sorting', { exact: true });
  const choose = async (value: string) => {
    const saved = page.waitForResponse('**/api/me/settings');
    await sort.selectOption(value);
    await saved;
  };

  // The board opens with the newest requests anyway.
  await expect(sort).toHaveValue('new');
  await expect(board).toBeVisible();
  await expect(recent).toHaveCount(0);
  await choose('top');
  try {
    await recent.press('Enter');
    await expect(page.getByLabel('Sort by')).toHaveValue('new');
    await expect(recent).toHaveAttribute('aria-current', 'page');
    await expect(board).not.toHaveAttribute('aria-current');
    await expectAccessible(page);
    await board.press('Enter');
    await expect(page.getByLabel('Sort by')).toHaveValue('top');
    await expect(board).toHaveAttribute('aria-current', 'page');
    await expect(recent).not.toHaveAttribute('aria-current');
  } finally {
    await page.goto('/preferences');
    const saved = page.waitForResponse('**/api/me/settings');
    await page.getByRole('button', { name: 'Use the default for: Board sorting' }).press('Enter');
    await saved;
  }
  await expect(recent).toHaveCount(0);
});

test('the triage page says what it is for and that approval is off', async ({ page }) => {
  await signIn(page, 'admin', '/triage');
  await expect(page.getByText('Comments that wait for your approval.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Approval is off' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('main').getByRole('link', { name: 'Rules and features' }).press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Approve comments first' })).not.toBeChecked();
});
