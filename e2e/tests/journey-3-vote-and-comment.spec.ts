import { expect, test } from '@playwright/test';
import { expectAccessible, expectVisibleFocusRing, tabTo } from '../support/accessibility.ts';
import { mailpit } from '../support/env.ts';
import { signIn } from '../support/sign-in.ts';

test('journey 3: open a request, vote, comment, edit, delete', async ({ page, request }) => {
  const title = 'Printing cuts off the last column';
  const text = `Journey three ${Date.now()}`;
  await signIn(page, 'bob', '/?q=Printing+cuts');
  await page.getByRole('link', { name: title }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

  // An earlier run may have stopped in the middle, so the vote can be there already.
  const vote = page.getByRole('button', { name: `Upvote: ${title}` });
  const votes = async () => Number(await vote.innerText());
  const saved = () =>
    page.waitForResponse((response) => response.url().endsWith('/vote') && response.ok());
  if ((await vote.getAttribute('aria-pressed')) === 'true') {
    await Promise.all([saved(), vote.click()]);
  }
  const before = await votes();
  await vote.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(vote).toBeFocused();
  await expectVisibleFocusRing(page);
  await Promise.all([saved(), page.keyboard.press('Space')]);
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  expect(await votes()).toBe(before + 1);
  await expectAccessible(page);
  await page.reload();
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  await Promise.all([saved(), vote.press('Enter')]);
  await expect(vote).toHaveAttribute('aria-pressed', 'false');
  expect(await votes()).toBe(before);

  const field = page.getByLabel('Add a comment');
  await field.focus();
  await expectVisibleFocusRing(page);
  await page.keyboard.type(text);
  await tabTo(page, 'Post comment');
  await page.keyboard.press('Enter');
  const comment = page.getByRole('article').filter({ hasText: text });
  await expect(comment).toContainText('You');
  await expect(field).toHaveValue('');

  // Alice wrote the request. The API looks for new emails every five seconds.
  const search = new URLSearchParams({ query: `to:alice@feedbackhub.test "${text}"` });
  const emails = async () => (await request.get(`${mailpit}/api/v1/search?${search}`)).json();
  await expect.poll(emails, { timeout: 20_000 }).toMatchObject({
    messages: [{ Subject: `New comment on “${title}”` }],
  });

  await comment.getByRole('button', { name: 'Edit this comment' }).press('Enter');
  const edit = page.getByLabel('Edit comment');
  await expect(edit).toBeFocused();
  await expectAccessible(page);
  await edit.fill(`${text}, corrected`);
  await tabTo(page, 'Save');
  await page.keyboard.press('Enter');
  await expect(comment).toContainText('corrected');
  await expect(comment).toContainText('edited');
  await expect(comment.getByRole('button', { name: 'Edit this comment' })).toBeFocused();

  await tabTo(page, 'Delete this comment');
  await expectVisibleFocusRing(page);
  await page.keyboard.press('Enter');
  const question = page.getByRole('dialog', { name: 'Delete this comment?' });
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(comment).toHaveCount(0);
  await expect(page.locator('#comments')).toBeFocused();
});
