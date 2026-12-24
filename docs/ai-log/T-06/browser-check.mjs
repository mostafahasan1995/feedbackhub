// The browser checks of T-06. Run it like T-05/browser-check.mjs, with SEED_ADMIN_PASSWORD too.
// The answers of /api/bootstrap are made here, except with REAL=1: then the normal starts use the running API.
import { chromium } from 'playwright';

const BASE = 'http://localhost:8090';
const OUT = process.env.OUT;
const REAL = process.env.REAL === '1';
const KEY = 'feedbackhub.appearance';
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
};

const answer = (theme = 'system') => ({
  user: { id: '00000000-0000-4000-8000-000000000002', email: 'alice@feedbackhub.test', displayName: 'Alice Haddad', roles: ['user'] },
  settings: { 'ui.theme': theme, 'ui.language': 'en', 'list.sort': 'new', 'list.status': null, 'list.category': null, 'notifications.emailOnComment': true },
  features: { similarRequests: true },
  categories: [],
  statuses: [],
});
const json = (route, body) => route.fulfill({ json: body });
const problem = (route, status, code, detail) =>
  route.fulfill({ status, contentType: 'application/problem+json', body: JSON.stringify({ status, title: 'x', detail, code }) });
const normal = (route) => (REAL ? route.continue() : json(route, answer()));

const browser = await chromium.launch();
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
const width = (page) => page.evaluate(() => document.documentElement.scrollWidth);
const focused = (page) => page.evaluate(() => document.activeElement.textContent.trim());
const mode = (page) => page.evaluate(() => document.documentElement.dataset.mode ?? 'none');
const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const cached = (page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const DARK = 'rgb(14, 16, 38)';

/** A signed-in browser. `bootstrap` can be replaced at any time through the returned object. */
async function open(name, password, path = '/') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const user = { page, context, bootstrap: normal, calls: [], requests: [], console: [] };
  page.on('request', (request) => user.requests.push(request.url()));
  page.on('console', (message) => user.console.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => user.console.push(`pageerror: ${error.message}`));
  await page.route('**/api/bootstrap', (route) => {
    user.calls.push(route.request().headers().authorization ?? 'no token');
    return user.bootstrap(route);
  });
  await page.goto(`${BASE}${path}`);
  await page.getByLabel(/email/i).fill(`${name}@feedbackhub.test`);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.keyboard.press('Enter');
  await page.locator('h1').waitFor();
  await page.waitForLoadState('networkidle');
  return user;
}

const alice = await open('alice', process.env.SEED_USER_PASSWORD);
const { page } = alice;

// One call, with the token.
check('one bootstrap call at the first start, with the token', alice.calls.length === 1 && alice.calls[0].startsWith('Bearer ey'), alice.calls.length);
alice.calls.length = 0;
await page.reload();
await page.waitForLoadState('networkidle');
check('one bootstrap call after a reload', alice.calls.length === 1, alice.calls.length);
check('the empty state', (await page.locator('.state h2').innerText()) === 'No requests yet');
check('no message in the console', alice.console.length === 0, alice.console.join(' | '));

// The states and a message, in both themes and sizes.
const shoot = async (name) => {
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.screenshot({ path: `${OUT}/${name}-${theme}.png` });
  }
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 800 });
  check(`${name}: nothing scrolls sideways at 360 px`, (await width(page)) <= 360, await width(page));
  await page.screenshot({ path: `${OUT}/${name}-dark-360.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
};
await shoot('empty');

let release;
alice.bootstrap = (route) => new Promise((resolve) => (release = () => resolve(normal(route))));
await page.reload();
await page.locator('.sk').first().waitFor();
check('loading: the header is there before the answer', (await page.locator('.me').innerText()) === 'AH');
await shoot('loading');
release();
await page.locator('.state h2').waitFor();

alice.bootstrap = (route) => problem(route, 500, 'internal_server_error', 'x');
await page.reload();
await page.getByRole('heading', { name: 'The board did not load' }).waitFor();
check('an error on the page gives no second message', (await page.locator('.toast').count()) === 0);
await shoot('error');
alice.calls.length = 0;
for (let i = 0; i < 10 && (await focused(page)) !== 'Try again'; i++) await page.keyboard.press('Tab');
check('Tab reaches "Try again"', (await focused(page)) === 'Try again');

// It fails again: the button and its focus stay, and a message says so.
for (const theme of ['light', 'dark'])
  for (const size of [1280, 360]) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: size, height: 800 });
    const name = `message, ${theme} ${size}`;
    await page.keyboard.press('Enter');
    await page.locator('.toast').waitFor();
    check(`${name}: the focus is still on "Try again"`, (await focused(page)) === 'Try again');
    check(`${name}: nothing scrolls sideways`, (await width(page)) <= size, await width(page));
    await page.keyboard.press('Tab');
    check(`${name}: the next Tab is "Close", with a visible ring`, (await focused(page)) === 'Close' && (await ring(page)) >= 3, `${await ring(page)}:1`);
    check(`${name}: the ring goes around the whole word`, await page.evaluate(() => document.activeElement.scrollWidth <= document.activeElement.clientWidth));
    await page.screenshot({ path: `${OUT}/message-${theme}${size === 360 ? '-360' : ''}.png` });
    await page.keyboard.press('Enter');
    // One second is less than the message's own time.
    const closed = await page.locator('.toast').waitFor({ state: 'detached', timeout: 1000 }).then(() => true, () => false);
    check(`${name}: Enter closes it`, closed);
    await page.keyboard.press('Shift+Tab');
    check(`${name}: Shift+Tab is back on "Try again"`, (await focused(page)) === 'Try again', await focused(page));
  }
await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
await page.setViewportSize({ width: 1280, height: 800 });

// It works: the button stays while the app waits, then the focus moves to the heading.
alice.bootstrap = (route) => new Promise((resolve) => (release = () => resolve(normal(route))));
alice.calls.length = 0;
await page.keyboard.press('Enter');
await page.locator('.btn.busy').waitFor();
check('while it tries again, the focus stays on the busy button', (await focused(page)) === 'Try again');
release();
await page.getByRole('heading', { name: 'No requests yet' }).waitFor();
check('"Try again" brings the page back with one call', alice.calls.length === 1);
check('then the focus is on the heading', (await focused(page)) === 'What should we build next?', await focused(page));
alice.bootstrap = normal;

// No light flash: hold back the app's code and look at the page that is there without it.
await page.evaluate((key) => localStorage.setItem(key, '{"theme":"dark","language":"en"}'), KEY);
alice.bootstrap = (route) => json(route, answer('dark'));
let start;
const held = new Promise((resolve) => (start = resolve));
await page.route('**/main-*.js', async (route) => (await held, route.continue()));
await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => document.querySelector('app-root') && getComputedStyle(document.body).margin === '0px');
check('dark before the app starts, on a light device', (await background(page)) === DARK, await background(page));
await page.screenshot({ path: `${OUT}/first-paint-dark.png` });
start();
await page.locator('.state h2').waitFor();
check('still dark after the start', (await background(page)) === DARK && (await mode(page)) === 'dark');
await page.unroute('**/main-*.js');

// The server wins over the cache.
alice.bootstrap = (route) => json(route, answer('light'));
await page.reload();
await page.locator('.state h2').waitFor();
check("the server's theme wins over the cache", (await mode(page)) === 'light', `${await mode(page)}, cache ${await cached(page)}`);
check('the cache follows', (await cached(page)) === '{"theme":"light","language":"en"}');

// Admin address.
alice.bootstrap = normal;
await page.goto(`${BASE}/admin`);
await page.locator('main h1').waitFor();
check('alice on /admin: not found', (await page.locator('main h1').innerText()) === 'Page not found' && page.url() === `${BASE}/admin`, page.url());
check('title', (await page.title()) === 'Page not found · FeedbackHub', await page.title());
await shoot('not-found');
await page.getByRole('link', { name: 'Back to the board' }).focus();
await page.keyboard.press('Enter');
await page.waitForURL(`${BASE}/`);
await page.waitForFunction(() => document.activeElement.localName === 'h1');
check('after a navigation the focus is on the heading', (await focused(page)) === 'What should we build next?', await focused(page));

const admin = await open('admin', process.env.SEED_ADMIN_PASSWORD, '/admin');
check('the admin on /admin: the page', (await admin.page.locator('main h1').innerText()) === 'Admin');
await admin.context.close();

// Refused.
alice.bootstrap = (route) => problem(route, 403, 'registration_refused', 'Only some email domains may register.');
const refused = alice.bootstrap;
alice.bootstrap = (route) => problem(route, 500, 'internal_server_error');
await page.goto(`${BASE}/`);
await page.getByRole('button', { name: 'Try again' }).waitFor();
alice.bootstrap = refused;
await page.getByRole('button', { name: 'Try again' }).press('Enter');
await page.locator('app-refused').waitFor();
await page.waitForTimeout(500);
check('"Try again" ends in a refusal: no message on top of the page', (await page.locator('.toast').count()) === 0);
await page.goto(`${BASE}/refused`);
await page.locator('app-refused').waitFor();
check('also on the address /refused', page.url() === `${BASE}/refused`);
await page.goto(`${BASE}/`);
await page.locator('app-refused').waitFor();
await page.evaluate(() => { history.pushState(null, '', '/requests/x'); history.pushState(null, '', '/admin'); });
await page.goBack();
await page.goBack();
await page.waitForTimeout(500);
check('Back stays on the refusal page', (await page.locator('main h1').innerText()) === 'You cannot use this board' && (await page.locator('.sk').count()) === 0, page.url());
await page.goto(`${BASE}/requests/x`);
await page.locator('app-refused').waitFor();
check('its title', (await page.title()) === 'You cannot use this board · FeedbackHub', await page.title());
check('a refused user sees the reason, on their address', (await page.locator('main').innerText()).includes('Only some email domains') && page.url() === `${BASE}/requests/x`, page.url());
await shoot('refused');
await page.getByRole('button', { name: 'Sign out' }).focus();
await page.keyboard.press('Enter');
await page.getByRole('textbox', { name: 'Password' }).waitFor();
check('its button ends on the Keycloak login page', page.url().startsWith(`${BASE}/auth/realms/feedbackhub/`));

const origins = [...new Set([...alice.requests, ...admin.requests].filter((u) => !u.startsWith('data:')).map((u) => new URL(u).origin))];
check('every request goes to our origin', origins.join() === BASE, origins.join(', '));

await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
