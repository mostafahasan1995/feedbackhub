// The browser checks of T-05. How to run them is in ../T-05.md. T-07 replaces them with the e2e package.
import { chromium } from 'playwright';

const BASE = 'http://localhost:8090';
const OUT = process.env.OUT;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
};

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  colorScheme: 'light',
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const requests = [];
const messages = [];
page.on('request', (request) => requests.push(request));
page.on('console', (message) => messages.push(`${message.type()}: ${message.text()}`));
page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`));

const signIn = async () => {
  await page.getByLabel(/email/i).fill('alice@feedbackhub.test');
  await page.getByRole('textbox', { name: 'Password' }).fill(process.env.SEED_USER_PASSWORD);
  await page.keyboard.press('Enter');
  await page.locator('.me').waitFor();
};
const focused = () =>
  page.evaluate(() => {
    const e = document.activeElement;
    return `${e.localName} "${(e.getAttribute('aria-label') ?? e.textContent).trim()}"`;
  });
/** Contrast between the focus ring of the focused element and what is behind it. 3 is the minimum. */
const ring = (page) =>
  page.evaluate(() => {
    const e = document.activeElement;
    const style = getComputedStyle(e);
    let behind = e.parentElement;
    while (getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement;
    const light = (colour) => {
      const [r, g, b] = colour.match(/[\d.]+/g).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [a, b] = [light(style.outlineColor), light(getComputedStyle(behind).backgroundColor)].sort((x, y) => y - x);
    return style.outlineStyle === 'none' ? 0 : Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
  });
const width = () => page.evaluate(() => document.documentElement.scrollWidth);

// Deep link, signed out.
await page.goto(`${BASE}/requests/x`);
await page.waitForURL(/\/auth\/realms\/feedbackhub\//);
const login = requests.map((r) => r.url()).find((u) => u.includes('/protocol/openid-connect/auth?'));
check('sign-in uses code flow + PKCE', /response_type=code&/.test(login) && /code_challenge_method=S256/.test(login));
await signIn();
check('after the sign-in the deep link is back', page.url() === `${BASE}/requests/x`, page.url());

// The board.
messages.length = 0;
await page.goto(`${BASE}/`);
await page.locator('.me').waitFor();
await page.evaluate(() => document.fonts.ready);
check('initials', (await page.locator('.me').innerText()) === 'AH', await page.locator('.me').innerText());
check('title', (await page.title()) === 'Board · FeedbackHub', await page.title());
const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
check('own fonts are loaded', fonts.includes('Figtree') && fonts.includes('Gabarito'), [...new Set(fonts)].join(', '));

// Four pictures, with the account menu closed.
for (const scheme of ['light', 'dark'])
  for (const size of [1280, 360]) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: size, height: 800 });
    check(`nothing scrolls sideways, ${scheme} ${size}`, (await width()) <= size, await width());
    await page.screenshot({ path: `${OUT}/shell-${scheme}-${size}.png` });
  }
await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
await page.setViewportSize({ width: 1280, height: 800 });

// Keyboard only.
await page.keyboard.press('Tab');
check('first Tab: the skip link', /Skip to content/.test(await focused()), await focused());
await page.keyboard.press('Enter');
check('the skip link moves the focus and keeps the address', /^main/.test(await focused()) && page.url() === `${BASE}/`);
await page.reload();
await page.locator('.me').waitFor();
const order = [];
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Tab');
  order.push(await focused());
}
check('Tab order', order.at(-1).includes('Account menu'), order.join(' > '));
await page.keyboard.press('Enter');
check('Enter opens the account menu', await page.locator('#menu').isVisible());
check('the menu names alice', (await page.locator('#menu').innerText()).includes('Alice Haddad'));
await page.screenshot({ path: `${OUT}/menu.png` });
await page.keyboard.press('Escape');
check('Escape closes it, the focus stays on the button', !(await page.locator('#menu').isVisible()) && (await focused()).includes('Account menu'));
await page.keyboard.press('Enter');
await page.keyboard.press('Tab');
check('Tab reaches "Sign out"', /Sign out/.test(await focused()), await focused());
for (const scheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  check(`the focus ring on "Sign out" is visible, ${scheme}`, (await ring(page)) >= 3, `${await ring(page)}:1`);
  await page.screenshot({ path: `${OUT}/menu-focus-${scheme}.png` });
}
await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });

// Tokens and origins.
const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
check('no token in the browser storage', !/eyJ/.test(stored), stored);
check('no message in the console', messages.length === 0, messages.join(' | '));

await page.keyboard.press('Enter');
await page.getByRole('textbox', { name: 'Password' }).waitFor();
check('sign out ends on the Keycloak login page', page.url().startsWith(`${BASE}/auth/realms/feedbackhub/`));

const origins = [...new Set(requests.map((r) => new URL(r.url())).filter((u) => u.protocol !== 'data:').map((u) => u.origin))];
check('every request goes to our origin', origins.join() === BASE, `${requests.length} requests, ${origins.join(', ')}`);
const withToken = [];
for (const r of requests) if (/^bearer/i.test((await r.allHeaders().catch(() => ({}))).authorization ?? '')) withToken.push(new URL(r.url()).pathname);
check('the token goes only to /api', withToken.every((p) => p.startsWith('/api/')), [...new Set(withToken)].join(', ') || 'no API call yet');

await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
