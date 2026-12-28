import { type APIRequestContext, expect, type Page } from '@playwright/test';

/** Calls the API as the user who is signed in on this page.. */
export async function apiOf(page: Page, request: APIRequestContext) {
  const call = page.waitForRequest('**/api/bootstrap');
  await page.reload();
  const { authorization } = await (await call).allHeaders();
  return async (method: 'GET' | 'POST' | 'DELETE', path: string, data?: object) => {
    const answer = await request.fetch(`/api${path}`, { method, data, headers: { authorization } });
    expect(answer.ok(), `${method} ${path}: ${answer.status()}`).toBe(true);
    return answer.status() === 204 ? undefined : answer.json();
  };
}

/** A new request of this user. Whoever calls it deletes it at the end. */
export async function addRequest(api: Awaited<ReturnType<typeof apiOf>>, title: string) {
  const { categories } = await api('GET', '/bootstrap');
  const description = 'Written by a browser test, which deletes it again.';
  const { id } = await api('POST', '/requests', {
    title,
    description,
    categoryId: categories[0].id,
  });
  return id as string;
}
