import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing } from '../support/accessibility.ts';
import { signIn } from '../support/sign-in.ts';

/** What the page looked like in every frame since it was opened. */
interface Frame {
  dir: string;
  lang: string;
  heading: string;
}
type Watched = Window & { frames_: Frame[] };

async function chooseLanguage(page: Page, label: RegExp, language: 'ar' | 'en') {
  const saved = page.waitForResponse('**/api/me/settings');
  await page.getByLabel(label).selectOption(language);
  await saved;
}

/** Where an element is, counted from the side where the page begins to be read. */
const middle = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!;
  return box.x + box.width / 2;
};

test('Arabic: the page is mirrored and usable, also after a reload', async ({ page }) => {
  const html = page.locator('html');
  await signIn(page, 'alice', '/preferences');
  await chooseLanguage(page, /^(Language|اللغة)$/, 'ar');
  try {
    await expect(html).toHaveAttribute('dir', 'rtl');
    await expect(html).toHaveAttribute('lang', 'ar');
    await expect(page.getByRole('heading', { level: 1, name: 'التفضيلات' })).toBeVisible();
    await expect(page.locator('#language option')).toHaveText(['English', 'العربية']);

    // The list: filters on the right, the votes to the right of the titles.
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ما الذي نبنيه بعد ذلك؟' })).toBeVisible();
    await expect(page.locator('.item').first()).toBeVisible();
    expect(await middle(page, '.rail')).toBeGreaterThan(await middle(page, '.item h3'));
    expect(await middle(page, '.item .vote')).toBeGreaterThan(await middle(page, '.item h3'));
    // The names that every installation starts with are in Arabic too.
    const statusFilter = page.getByRole('group', { name: 'الحالة', exact: true });
    await expect(statusFilter.getByRole('button', { name: 'مخطط له', exact: true })).toBeVisible();
    const categoryFilter = page.getByRole('group', { name: 'الفئة', exact: true });
    await expect(categoryFilter.getByRole('button', { name: 'خطأ', exact: true })).toBeVisible();
    await expectAccessible(page);
    // The search goes into the form as its title. This one is too short for it.
    await page.locator('.find input').fill('zzzz');
    await expect(page.getByText('لا توجد نتائج')).toBeVisible();

    // The form.
    await page.locator('header').getByRole('button', { name: 'طلب جديد' }).press('Enter');
    const form = page.getByRole('dialog');
    await form.getByRole('button', { name: 'إرسال الطلب' }).press('Enter');
    await expect(form.getByText('أضف بضع كلمات ليجده الآخرون.')).toBeVisible();
    await expectVisibleFocusRing(page);
    await expectAccessible(page);
    const title = `طلب تجريبي ${Date.now()}`;
    await form.locator('input:not([type=radio])').first().fill(title);
    await form.locator('textarea').fill('نص كافٍ لوصف هذا الطلب التجريبي.');
    await form.locator('label:has(input[type=radio])').first().click();
    await form.getByRole('button', { name: 'إرسال الطلب' }).press('Enter');
    await expect(page.getByText('أُرسل الطلب')).toBeVisible();
    await page.goto('/?sort=new');
    await page.getByRole('link', { name: title }).click();
    await page.getByRole('button', { name: 'حذف', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'حذف الطلب' }).click();
    await expect(page.getByText('حُذف الطلب')).toBeVisible();

    // A reload never shows a frame from left to right, or one with English texts.
    await page.addInitScript(() => {
      const frames: Frame[] = [];
      (window as unknown as Watched).frames_ = frames;
      const look = () => {
        const { dir, lang } = document.documentElement;
        frames.push({ dir, lang, heading: document.querySelector('h1')?.textContent?.trim() ?? '' });
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto('/');
    await page.reload();
    await expect(page.locator('.item').first()).toBeVisible();
    const frames = await page.evaluate(() => (window as unknown as Watched).frames_);
    expect(frames.length).toBeGreaterThan(3);
    expect(frames.filter(({ dir, lang }) => dir !== 'rtl' || lang !== 'ar')).toEqual([]);
    expect(frames.filter(({ heading }) => /[a-z]/i.test(heading))).toEqual([]);
  } finally {
    await page.goto('/preferences');
    await page.getByLabel(/^(Language|اللغة)$/).waitFor();
    if ((await html.getAttribute('lang')) === 'ar') {
      const saved = page.waitForResponse('**/api/me/settings');
      await page.getByRole('button', { name: /اللغة/ }).click();
      await saved;
    }
  }
  await expect(html).toHaveAttribute('dir', 'ltr');
});

/** Takes the language back to the one of the app, as the first test of this file does. */
async function resetLanguage(page: Page) {
  await page.goto('/preferences');
  await page.getByLabel(/^(Language|اللغة)$/).waitFor();
  if ((await page.locator('html').getAttribute('lang')) !== 'ar') return;
  const saved = page.waitForResponse('**/api/me/settings');
  await page.getByRole('button', { name: /اللغة/ }).click();
  await saved;
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}

/** Cleans up in any case. When the work has failed, its error is the one that counts. */
async function thenCleanUp(work: () => Promise<void>, cleanUp: () => Promise<void>) {
  try {
    await work();
  } catch (error) {
    await cleanUp().catch(() => undefined);
    throw error;
  }
  await cleanUp();
}

test('an admin gives a new category an Arabic name, and the Arabic page shows it', async ({
  page,
}) => {
  const now = Date.now();
  const [name, nameAr] = [`Praise ${now}`, `مديح ${now}`];
  await signIn(page, 'admin', '/admin/lists');
  const list = page.getByRole('region', { name: 'Categories', exact: true });

  const work = async () => {
    await list.getByLabel('New category', { exact: true }).fill(name);
    await list.getByLabel('Arabic name of the new category').fill(nameAr);
    await list.getByLabel('Arabic name of the new category').press('Enter');
    await expect(list.getByLabel(`Arabic name of ${name}`)).toHaveValue(nameAr);
    await expect(list.getByLabel(`Name of ${name}`, { exact: true })).toHaveValue(name);

    // A category row is as high as a status row, also with one button less.
    const heights = await page
      .locator('app-admin-list li')
      .evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));
    expect(new Set(heights).size, `heights ${heights.join(', ')}`).toBe(1);

    // From here on no reload: only the links of the app.
    let loads = 0;
    page.on('load', () => (loads += 1));
    await page.getByRole('button', { name: 'account menu' }).click();
    await page.getByRole('link', { name: 'Preferences' }).click();
    await chooseLanguage(page, /^(Language|اللغة)$/, 'ar');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await page.locator('header a').first().click();
    const filter = page.getByRole('group', { name: 'الفئة', exact: true });
    await expect(filter.getByRole('button', { name: nameAr, exact: true })).toBeVisible();
    await expect(filter.getByText(name)).toHaveCount(0);
    await page.locator('header').getByRole('button', { name: 'طلب جديد' }).click();
    await expect(page.getByRole('dialog').getByRole('radio', { name: nameAr })).toHaveCount(1);
    await expect(page.getByRole('dialog').getByText(name)).toHaveCount(0);
    expect(loads).toBe(0);
  };
  await thenCleanUp(work, async () => {
    await resetLanguage(page);
    await page.goto('/admin/lists');
    // Not there when adding has failed: do not wait until the test ends.
    await page.getByRole('button', { name: `Delete ${name}` }).click({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Delete category' }).click();
    await expect(page.locator('#toasts')).toContainText('Deleted');
  });
});

/** What is wrong in the first line of a retired row: parts on each other, cut words, small buttons. */
const faultsOf = (page: Page, id: string) =>
  page.locator(`[data-k="${id}"] .bar`).first().evaluate((bar) => {
    const faults: string[] = [];
    const parts: { name: string; box: DOMRect }[] = [];
    const texts = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      for (const { 0: word, index } of texts.currentNode.textContent!.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(texts.currentNode, index);
        range.setEnd(texts.currentNode, index + word.length);
        const boxes = [...range.getClientRects()];
        if (new Set(boxes.map(({ top }) => Math.round(top))).size > 1) faults.push(`cut: ${word}`);
        parts.push(...boxes.map((box) => ({ name: word, box })));
      }
    }
    for (const part of bar.querySelectorAll('.pip, button')) {
      const box = part.getBoundingClientRect();
      parts.push({ name: part.id || 'the circle', box });
      if (part.matches('button') && (box.width < 44 || box.height < 44))
        faults.push(`${part.id}: ${box.width} x ${box.height}`);
    }
    const apart = (a: DOMRect, b: DOMRect) =>
      a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 2 || b.bottom <= a.top + 2;
    parts.forEach((a, index) => {
      for (const b of parts.slice(index + 1))
        if (!apart(a.box, b.box)) faults.push(`${a.name} on ${b.name}`);
    });
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth > clientWidth) faults.push(`the page: ${scrollWidth} px`);
    return faults;
  });

test('a retired row with two names has room for them on a phone', async ({ page }) => {
  const rows = {
    'Under review': '20000000-0000-4000-8000-000000000002',
    Improvement: '10000000-0000-4000-8000-000000000003',
  };
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page, 'admin', '/admin/lists');
  /** "Retire" or "Restore" on both rows. */
  const press = async (button: string) => {
    for (const name of Object.keys(rows)) {
      const saved = page.waitForResponse((answer) => answer.request().method() === 'PATCH');
      await page.getByRole('button', { name: `${button} ${name}`, exact: true }).click();
      expect((await saved).ok()).toBe(true);
    }
  };
  const look = async (language: string) => {
    for (const [name, id] of Object.entries(rows)) {
      await expect(page.locator(`[data-k="${id}"] .off`)).toHaveCount(2);
      expect.soft(await faultsOf(page, id), `${name}, page in "${language}"`).toEqual([]);
    }
  };
  const work = async () => {
    await press('Retire');
    await look('en');
    await page.goto('/preferences');
    await chooseLanguage(page, /^(Language|اللغة)$/, 'ar');
    await page.goto('/admin/lists');
    await look('ar');
  };
  await thenCleanUp(work, async () => {
    await resetLanguage(page);
    await page.goto('/admin/lists');
    await press('Restore');
  });
});
