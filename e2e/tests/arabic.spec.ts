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

test('an admin gives a new category an Arabic name, and the Arabic page shows it', async ({
  page,
}) => {
  const html = page.locator('html');
  const now = Date.now();
  const [name, nameAr] = [`Praise ${now}`, `مديح ${now}`];
  await signIn(page, 'admin', '/admin/lists');
  const list = page.getByRole('region', { name: 'Categories', exact: true });
  await list.getByLabel('New category', { exact: true }).fill(name);
  await list.getByLabel('Arabic name of the new category').fill(nameAr);
  await list.getByLabel('Arabic name of the new category').press('Enter');
  try {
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
    await expect(html).toHaveAttribute('lang', 'ar');
    await page.locator('header a').first().click();
    const filter = page.getByRole('group', { name: 'الفئة', exact: true });
    await expect(filter.getByRole('button', { name: nameAr, exact: true })).toBeVisible();
    await expect(filter.getByText(name)).toHaveCount(0);
    await page.locator('header').getByRole('button', { name: 'طلب جديد' }).click();
    await expect(page.getByRole('dialog').getByRole('radio', { name: nameAr })).toHaveCount(1);
    await expect(page.getByRole('dialog').getByText(name)).toHaveCount(0);
    expect(loads).toBe(0);
  } finally {
    await page.goto('/preferences');
    await page.getByLabel(/^(Language|اللغة)$/).waitFor();
    if ((await html.getAttribute('lang')) === 'ar')
      await chooseLanguage(page, /^(Language|اللغة)$/, 'en');
    await page.goto('/admin/lists');
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await page.getByRole('button', { name: 'Delete category' }).click();
    await expect(page.getByText('Deleted', { exact: true })).toBeVisible();
  }
});
