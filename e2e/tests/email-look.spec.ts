import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { mailpit } from '../support/env.ts';

// Keycloak's own account page: this test is about Keycloak's emails, and the app stays out of it.
const account = '/auth/realms/feedbackhub/account/';

// The light tokens of docs/design/prototype.html: --band and --blue, --paper, --ink.
const blue = 'rgb(42, 60, 255)';
const paper = 'rgb(255, 255, 255)';
const ink = 'rgb(18, 20, 58)';

interface Email {
  HTML: string;
  Text: string;
}

/** The newest email with this subject to this address. */
async function newestEmail(request: APIRequestContext, to: string, subject: string): Promise<Email> {
  const query = new URLSearchParams({ query: `to:${to} subject:"${subject}"` });
  const newest = async (): Promise<string | undefined> =>
    (await (await request.get(`${mailpit}/api/v1/search?${query}`)).json()).messages[0]?.ID;
  await expect.poll(newest, { timeout: 20_000 }).toBeTruthy();
  return (await request.get(`${mailpit}/api/v1/message/${await newest()}`)).json();
}

/** The first colour behind this element that is not see-through. */
const colourBehind = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => {
    let behind: Element | null = element;
    while (behind && getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') {
      behind = behind.parentElement;
    }
    return behind ? getComputedStyle(behind).backgroundColor : 'none';
  });

/** Shows the HTML part as a mail program would, and checks the frame around Keycloak's text. */
async function expectOurFrame(page: Page, { HTML, Text }: Email, firstWords: string): Promise<void> {
  // The text part is Keycloak's own and holds the link.
  expect(Text.startsWith(firstWords)).toBe(true);
  const link = /http\S+/.exec(Text)![0];

  await page.setContent(HTML);
  // Keycloak's text is still there, and its one link goes where the text part says.
  await expect(page.locator('p').first()).toContainText(firstWords);
  const button = page.getByRole('link');
  await expect(button).toHaveAttribute('href', link);

  // The name of the board on the blue band.
  const name = page.getByText('FeedbackHub', { exact: true });
  await expect(name).toHaveCSS('color', paper);
  await expect(name).toHaveCSS('background-color', blue);

  // The text in ink on paper, with room around it, in a font that the reader's machine has.
  const text = page.locator('td').filter({ has: page.locator('p') }).last();
  await expect(text).toHaveCSS('color', ink);
  await expect(text).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect(await colourBehind(page, 'p')).toBe(paper);
  for (const side of ['padding-top', 'padding-left', 'padding-right']) {
    expect(parseFloat(await text.evaluate((cell, s) => getComputedStyle(cell).getPropertyValue(s), side))).toBeGreaterThanOrEqual(24);
  }
  await expect(text).toHaveCSS('font-family', /^system-ui/);
  await expect(button).toHaveCSS('color', paper);
  await expect(button).toHaveCSS('background-color', blue);

  // What a mail program drops or blocks is not there: a stylesheet, a web font, a class, a picture, a second address.
  const withoutLink = HTML.replaceAll(link.replaceAll('&', '&amp;'), '');
  expect(withoutLink).not.toMatch(/<style|<link|<img|<script|class=|@import|@font-face|url\(|https?:|\/\//i);
  expect(HTML).not.toMatch(/Gabarito|Figtree/);

  // It fits a phone.
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
}

/** The new password, twice. */
async function choosePassword(page: Page, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'New Password' }).fill(password);
  await page.getByRole('textbox', { name: 'Confirm password' }).fill(password);
  await page.getByRole('button', { name: 'Submit' }).click();
}

async function expectSignedIn(page: Page, email: string): Promise<void> {
  // From the start of the name: the sign-in page has a field "Username or email" with the same value.
  await expect(page.getByRole('textbox', { name: /^Email/ })).toHaveValue(email);
}

test('Keycloak\'s emails "confirm your address" and "new password" have our frame, and their links work', async ({
  browser,
  page,
  request,
}) => {
  // Nobody else uses this person.
  const username = `email-look-${crypto.randomUUID()}`;
  const email = `${username}@feedbackhub.test`;

  await page.goto(account);
  await page.getByRole('link', { name: 'Register' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('First name').fill('Email');
  await page.getByLabel('Last name').fill('Look');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('You need to verify your email address')).toBeVisible();

  await expectOurFrame(
    page,
    await newestEmail(request, email, 'Verify email'),
    'Someone has created a FeedbackHub account with this email address.',
  );
  // The link of the HTML part confirms the address: Keycloak goes on to the password.
  await page.getByRole('link').click();
  await choosePassword(page, `first ${username}`);
  await expectSignedIn(page, email);

  // Another browser, where nobody is signed in.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const forgetful = await context.newPage();
    await forgetful.goto(account);
    await forgetful.getByRole('link', { name: 'Forgot password?' }).click();
    await forgetful.getByLabel('Username or email').fill(email);
    await forgetful.getByRole('button', { name: 'Submit' }).click();
    await expect(forgetful.getByText('You should receive an email shortly')).toBeVisible();

    await expectOurFrame(
      forgetful,
      await newestEmail(request, email, 'Reset password'),
      "Someone just requested to change your FeedbackHub account's credentials.",
    );
    // The link of the HTML part lets the person choose a new password.
    await forgetful.getByRole('link').click();
    await choosePassword(forgetful, `second ${username}`);
    await expectSignedIn(forgetful, email);
  } finally {
    await context.close();
  }
});
