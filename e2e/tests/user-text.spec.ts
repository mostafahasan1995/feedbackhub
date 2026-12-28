import { expect, test, type Page } from '@playwright/test';
import { signIn } from '../support/sign-in.ts';

/** What people can write. The answers of the API are changed here, so nothing is saved. */
interface Written {
  title: string;
  description: string;
  name: string;
  comment: string;
}

async function pretend(page: Page, { title, description, name, comment }: Written): Promise<void> {
  const change = (url: RegExp, edit: (answer: any) => any) =>
    page.route(url, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({ response, json: edit(await response.json()) });
    });
  const request = (answer: any) => ({
    ...answer,
    title,
    description,
    category: { ...answer.category, name },
    author: { id: '99999999-0000-4000-8000-000000000001', displayName: name },
  });
  const user = (answer: any) => ({ ...answer, user: { ...answer.user, displayName: name } });
  await change(/\/api\/bootstrap$/, user);
  await change(/\/api\/requests\?/, (list) => ({ ...list, items: list.items.map(request) }));
  await change(/\/api\/requests\/[^/]+$/, request);
  await change(/\/comments$/, (page) => ({
    ...page,
    items: page.items.map((one: object) => ({
      ...one,
      body: comment,
      author: { id: '99999999-0000-4000-8000-000000000001', displayName: name },
    })),
  }));
}

// A call of the page can still be on its way when a test ends.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

/** Everything that is wider than the box it is in, or than the screen. Rows that scroll are fine. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const found = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth)
      found.push(`the page: ${document.documentElement.scrollWidth} px`);
    const boxes = '.item, .item > div, .col, .lead > div, .cm > div, .box, .dl dt, .menu, .toast, dialog';
    for (const box of document.querySelectorAll(boxes)) {
      if (box.clientWidth > 0 && box.scrollWidth > box.clientWidth)
        found.push(`${box.className || box.tagName}: ${box.scrollWidth} px in ${box.clientWidth}`);
    }
    return [...new Set(found)];
  });

test('a long word does not make anything wider than its place', async ({ page }) => {
  // The longest texts that the API takes, each a single word.
  await pretend(page, {
    title: 'W'.repeat(90),
    description: 'W'.repeat(1200),
    name: 'W'.repeat(60),
    comment: 'W'.repeat(600),
  });
  await signIn(page, 'admin');
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    // With a search, so that the matches are marked.
    for (const address of ['/', '/?q=w']) {
      await page.goto(address);
      await expect(page.getByRole('article').first()).toBeVisible();
      expect.soft(await tooWide(page), `${address} at ${width} px`).toEqual([]);
    }
    await page.getByRole('button', { name: 'account menu' }).click();
    await expect(page.locator('.menu')).toBeVisible();
    expect.soft(await tooWide(page), `the menu at ${width} px`).toEqual([]);
    await page.keyboard.press('Escape');

    await page.goto('/?q=printing');
    await page.getByRole('article').first().getByRole('link').click();
    await expect(page.locator('#comments')).toHaveText(/comment/);
    await expect(page.getByRole('heading', { name: 'Triage' })).toBeVisible();
    expect.soft(await tooWide(page), `the request at ${width} px`).toEqual([]);
  }
});

for (const text of ['{{title}}', '{{ name }} and {{votes}}']) {
  test(`the text ${text} is shown as it is`, async ({ page }) => {
    await pretend(page, { title: text, description: text, name: text, comment: text });
    await signIn(page, 'bob');
    const vote = page.getByRole('button', { name: `Upvote: ${text}, ` }).first();
    await expect(vote).toBeVisible();
    await page.goto('/?q=printing');
    await page.getByRole('article').getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(text);
    await expect(vote).toBeVisible();
    await expect(page.locator('.lead app-byline')).toContainText(`${text}, `);
  });
}
