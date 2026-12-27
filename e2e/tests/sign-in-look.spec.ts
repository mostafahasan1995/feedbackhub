import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing } from '../support/accessibility.ts';

// The tokens of docs/design/prototype.html: --blue, --paper and --band, light and dark.
const themes = [
  { colorScheme: 'light', button: 'rgb(42, 60, 255)', page: 'rgb(255, 255, 255)', band: 'rgb(42, 60, 255)' },
  { colorScheme: 'dark', button: 'rgb(147, 160, 255)', page: 'rgb(14, 16, 38)', band: 'rgb(36, 50, 212)' },
] as const;

const signIn = async (page: Page) => {
  await page.goto('/auth/realms/feedbackhub/account/');
  await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
};
const pages = [
  { name: 'sign in', open: signIn, button: 'Sign In' },
  {
    name: 'register',
    open: async (page: Page) => {
      await signIn(page);
      await page.getByRole('link', { name: 'Register' }).click();
    },
    button: 'Register',
  },
  {
    name: 'forgotten password',
    open: async (page: Page) => {
      await signIn(page);
      await page.getByRole('link', { name: 'Forgot password?' }).click();
    },
    button: 'Submit',
  },
];

for (const { name, open, button } of pages) {
  test(`Keycloak's page "${name}" has our colours and logo, light and dark, wide and narrow`, async ({
    page,
  }) => {
    await open(page);
    const send = page.getByRole('button', { name: button, exact: true });
    const colour = (selector: string) =>
      page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);

    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      for (const theme of themes) {
        await page.emulateMedia({ colorScheme: theme.colorScheme });
        await expect(send).toHaveCSS('background-color', theme.button);
        expect(await colour('body')).toBe(theme.page);
        expect(await colour('#kc-header')).toBe(theme.band);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expectAccessible(page);
    }

    // The logo is a picture of the stylesheet: it is there when the server has it.
    const logo = await page.locator('#kc-header-wrapper').evaluate((element) => {
      const picture = getComputedStyle(element, '::before').backgroundImage;
      return /^url\("(.*\/logo\.svg)"\)$/.exec(picture)?.[1] ?? '';
    });
    expect(logo).not.toBe('');
    expect((await page.request.get(logo)).ok()).toBe(true);

    // Keycloak gives the first field the focus on two of the three pages, not on "Register".
    await page.getByRole('textbox').first().focus();
    await expectVisibleFocusRing(page);
    await send.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(send).toBeFocused();
    await expectVisibleFocusRing(page);
  });
}
