import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { mailpit } from '../support/env.ts';

// Keycloak's own account page: these tests are about Keycloak, and the app stays out of them.
const account = '/auth/realms/feedbackhub/account/';
const wrongPassword = 'Invalid username or password.';

interface Person {
  username: string;
  email: string;
  password: string;
}

/** Nobody else uses this person, so a lock never meets another test or a demo user. */
function newPerson(): Person {
  const username = `journey-seven-${crypto.randomUUID()}`;
  return { username, email: `${username}@feedbackhub.test`, password: `right ${username}` };
}

const passwordField = (page: Page) => page.getByRole('textbox', { name: 'Password', exact: true });

async function enter(page: Page, name: string, password: string): Promise<void> {
  await page.getByLabel('Username or email').fill(name);
  await passwordField(page).fill(password);
  await page.keyboard.press('Enter');
}

/** The new password, twice. */
async function choosePassword(page: Page, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'New Password' }).fill(password);
  await page.getByRole('textbox', { name: 'Confirm password' }).fill(password);
  await page.getByRole('button', { name: 'Submit' }).click();
}

async function expectSignedIn(page: Page, { email }: Person): Promise<void> {
  // From the start of the name: the sign-in page has a field "Username or email" with the same value.
  await expect(page.getByRole('textbox', { name: /^Email/ })).toHaveValue(email);
}

/** The link in the newest email with this subject. */
async function linkFromEmail(
  request: APIRequestContext,
  { email }: Person,
  subject: string,
): Promise<string> {
  const query = new URLSearchParams({ query: `to:${email} subject:"${subject}"` });
  const newest = async (): Promise<string | undefined> =>
    (await (await request.get(`${mailpit}/api/v1/search?${query}`)).json()).messages[0]?.ID;
  await expect.poll(newest, { timeout: 20_000 }).toBeTruthy();
  const { Text } = await (await request.get(`${mailpit}/api/v1/message/${await newest()}`)).json();
  return /http\S+/.exec(Text)![0];
}

/** Asks for the email, and gives everything that the page answers. */
async function forgot(page: Page, name: string): Promise<string> {
  await page.goto(account);
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Username or email').fill(name);
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('You should receive an email shortly')).toBeVisible();
  return page.getByRole('main').innerText();
}

/** Fills in the form and confirms the email. After it, Keycloak asks for a password. */
async function register(page: Page, request: APIRequestContext, person: Person): Promise<void> {
  await page.goto(account);
  await page.getByRole('link', { name: 'Register' }).click();
  await page.getByLabel('Username').fill(person.username);
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('First name').fill('Journey');
  await page.getByLabel('Last name').fill('Seven');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('You need to verify your email address')).toBeVisible();
  await page.goto(await linkFromEmail(request, person, 'Verify email'));
}

test('journey 7: a weak password is refused with a reason, a forgotten one is replaced by email', async ({
  browser,
  page,
  request,
}) => {
  const person = newPerson();
  await register(page, request, person);

  await choosePassword(page, 'only-eleven');
  await expect(page.getByText('Invalid password: minimum length 12.')).toBeVisible();
  await choosePassword(page, person.username);
  await expect(page.getByText('must not be equal to the username')).toBeVisible();
  await choosePassword(page, person.email);
  await expect(page.getByText('must not be equal to the email')).toBeVisible();
  await choosePassword(page, person.password);
  await expectSignedIn(page, person);

  // Another browser, where nobody is signed in.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const forgetful = await context.newPage();
    const unknown = newPerson();
    const answer = await forgot(forgetful, unknown.email);
    const known = await forgot(forgetful, person.email);
    expect(known.replaceAll(person.email, unknown.email)).toBe(answer);

    await forgetful.goto(await linkFromEmail(request, person, 'Reset password'));
    const changed = { ...person, password: `changed ${person.username}` };
    await choosePassword(forgetful, changed.password);
    await expectSignedIn(forgetful, changed);

    await context.clearCookies();
    await forgetful.goto(account);
    await enter(forgetful, person.email, person.password);
    await expect(forgetful.getByText(wrongPassword)).toBeVisible();
    await enter(forgetful, person.email, changed.password);
    await expectSignedIn(forgetful, changed);
  } finally {
    await context.close();
  }
});

test('journey 7: after five wrong passwords the right one is refused too, until a new one is set by email', async ({
  context,
  page,
  request,
}) => {
  // Ten wrong passwords with a pause before each take their time.
  test.slow();
  const person = newPerson();
  await register(page, request, person);
  await choosePassword(page, person.password);
  await expectSignedIn(page, person);

  const signOut = async () => {
    await context.clearCookies();
    await page.goto(account);
  };
  const wrong = async (times: number) => {
    for (let time = 1; time <= times; time++) {
      // Two wrong passwords within a second lock for another reason: Keycloak takes them for a program.
      await page.waitForTimeout(1200);
      await enter(page, person.email, `wrong ${time}`);
      await expect(page.getByText(wrongPassword)).toBeVisible();
    }
  };

  // Four are not enough.
  await signOut();
  await wrong(4);
  await enter(page, person.email, person.password);
  await expectSignedIn(page, person);

  // The right one has set the count back to zero, so this is not the fifth.
  await signOut();
  await wrong(1);
  await enter(page, person.email, person.password);
  await expectSignedIn(page, person);

  await signOut();
  await wrong(5);
  await enter(page, person.email, person.password);
  await expect(page.getByText(wrongPassword)).toBeVisible();
  await expect(passwordField(page)).toBeVisible();

  // A new password by email ends the lock, in the browser that asked for it. The old one stays wrong.
  // With the link opened in another browser the lock stays, see docs/ai-log/T-33/lock.py.
  await forgot(page, person.email);
  await page.goto(await linkFromEmail(request, person, 'Reset password'));
  const changed = { ...person, password: `changed ${person.username}` };
  await choosePassword(page, changed.password);
  await expectSignedIn(page, changed);
  await signOut();
  await enter(page, person.email, person.password);
  await expect(page.getByText(wrongPassword)).toBeVisible();
  await enter(page, person.email, changed.password);
  await expectSignedIn(page, changed);
});
