import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { mailpit } from './env.ts';

export interface Person {
  username: string;
  email: string;
  password: string;
}

/** Nobody else uses this person, so a lock never meets another test or a demo user. */
export function newPerson(): Person {
  const username = `journey-seven-${crypto.randomUUID()}`;
  return { username, email: `${username}@feedbackhub.test`, password: `right ${username}` };
}

/** From the open sign-in page to the confirmed email. After it, Keycloak asks for a password. */
export async function register(page: Page, request: APIRequestContext, person: Person): Promise<void> {
  await page.getByRole('link', { name: 'Register' }).click();
  await page.getByLabel('Username').fill(person.username);
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('First name').fill('Journey');
  await page.getByLabel('Last name').fill('Seven');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('You need to verify your email address')).toBeVisible();
  await page.goto(await linkFromEmail(request, person, 'Verify email'));
}

/** The new password, twice. */
export async function choosePassword(page: Page, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'New Password' }).fill(password);
  await page.getByRole('textbox', { name: 'Confirm password' }).fill(password);
  await page.getByRole('button', { name: 'Submit' }).click();
}

/** The link in the newest email with this subject. */
export async function linkFromEmail(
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
