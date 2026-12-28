import Keycloak from 'keycloak-js';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { reducedMotion } from '../../testing/browser';
import { RealApp, textOf } from '../../testing/real-app';
import { ALICE, feedbackRequest, manyRequests, requestPage } from '../../testing/requests';
import { RequestsApi } from '../requests/requests-api';

const LIST = 'GET /api/requests';

describe('Board', () => {
  let app: RealApp;

  const query = (request: { request: { params: { keys(): string[]; get(k: string): unknown } } }) =>
    Object.fromEntries(
      request.request.params.keys().map((k) => [k, request.request.params.get(k)]),
    );
  const pressed = () => app.texts('.rail [aria-pressed="true"]');
  const search = () => app.find<HTMLInputElement>('#q')?.value;
  const heading = () => textOf(app.find('main .state h2'));

  describe('address and controls', () => {
    it('asks for the global defaults on an empty address', async () => {
      app = await RealApp.open('/');
      expect(query(await app.answer(LIST, requestPage(manyRequests(3))))).toEqual({
        sort: 'new',
        page: '1',
      });
      expect(app.router.url).toBe('/');
      expect(pressed()).toEqual(['Everyone', 'Any status', 'Any category']);
      expect(app.find<HTMLSelectElement>('#sort')?.value).toBe('new');
      expect(app.texts('app-request-row h3')).toHaveLength(3);
      expect(app.find('nav [aria-current="page"]')?.textContent).toContain('Board');
    });

    it('starts with the defaults of the user', async () => {
      const settings = { 'list.sort': 'top', 'list.status': 's1' } as const;
      app = await RealApp.open('/', { settings });
      expect(query(await app.answer(LIST, requestPage([])))).toEqual({
        sort: 'top',
        status: 's1',
        page: '1',
      });
      expect(pressed()).toEqual(['Everyone', 'New', 'Any category']);
      expect(app.find<HTMLSelectElement>('#sort')?.value).toBe('top');

      await app.press('Any status');
      expect(app.router.url).toBe('/?status=any');
      expect(query(await app.answer(LIST, requestPage([])))).toEqual({ sort: 'top', page: '1' });
    });

    it('shows on every control what the address says', async () => {
      app = await RealApp.open('/?mine=true&status=s1&category=c1&q=dark&sort=top&page=2');
      const page = requestPage(manyRequests(5), { page: 2, total: 15 });
      expect(query(await app.answer(LIST, page))).toEqual({
        mine: 'true',
        status: 's1',
        category: 'c1',
        q: 'dark',
        sort: 'top',
        page: '2',
      });
      expect(pressed()).toEqual(['My requests', 'New', 'Bug']);
      expect(search()).toBe('dark');
      expect(app.find<HTMLSelectElement>('#sort')?.value).toBe('top');
      expect(app.texts('.pager [aria-current="page"]')).toEqual(['2']);
      expect(app.texts('.pager .soft')).toEqual(['11 to 15 of 15']);
    });

    it('writes every control into the address and starts at page 1 again', async () => {
      app = await RealApp.open('/?page=2');
      const page = requestPage(manyRequests(5), { page: 2, total: 15 });
      await app.answer(LIST, page);
      const steps: [() => Promise<void>, string][] = [
        [() => app.press('My requests', '.rail'), '/?mine=true'],
        [() => app.press('New', '.rail'), '/?mine=true&status=s1'],
        [() => app.press('Bug', '.rail'), '/?mine=true&status=s1&category=c1'],
        [() => app.fill('#sort', 'top', 'change'), '/?mine=true&status=s1&category=c1&sort=top'],
        [() => app.press('Page 2'), '/?mine=true&status=s1&category=c1&sort=top&page=2'],
        [() => app.press('Everyone'), '/?status=s1&category=c1&sort=top'],
        [() => app.press('Any status'), '/?category=c1&sort=top'],
        [() => app.press('Any category'), '/?sort=top'],
        [() => app.fill('#sort', 'new', 'change'), '/'],
      ];
      for (const [step, url] of steps) {
        await step();
        expect(app.router.url).toBe(url);
        const asked = new URLSearchParams(url.slice(2));
        expect(query(await app.answer(LIST, page))).toEqual({
          sort: 'new',
          page: '1',
          ...Object.fromEntries(asked),
        });
      }
    });

    it('opens "My requests" from the account menu', async () => {
      app = await RealApp.open('/?q=dark');
      await app.answer(LIST, requestPage([]));
      await app.press('My requests', '.menu');
      expect(app.router.url).toBe('/?mine=true');
      await app.answer(LIST, requestPage([]));
      expect(search()).toBe('');
      expect(heading()).toBe('You have not submitted anything yet');
    });

    it('shows all requests of the user there, whatever the default filters are', async () => {
      app = await RealApp.open('/', {
        settings: { 'list.status': 's1', 'list.category': 'c1', 'list.sort': 'top' },
      });
      expect(query(await app.answer(LIST, requestPage([])))).toMatchObject({ status: 's1' });
      await app.press('My requests', '.menu');
      expect(query(await app.answer(LIST, requestPage([])))).toEqual({
        mine: 'true',
        sort: 'top',
        page: '1',
      });
      expect(pressed()).toEqual(['My requests', 'Any status', 'Any category']);
    });
  });

  it('signs in again with "Try again" after the session has ended', async () => {
    app = await RealApp.open('/');
    await app.answer(LIST, requestPage(manyRequests(3)));
    const keycloak = TestBed.inject(Keycloak);
    keycloak.authenticated = false;
    await app.press('New', '.rail');
    await app.fail(LIST, 401, 'unauthorized');
    expect(app.toasts).toEqual([
      'Your session has ended. Copy any text that you want to keep, then reload the page to sign in again.',
    ]);
    expect(keycloak.login).not.toHaveBeenCalled();
    await app.press('Try again');
    expect(keycloak.login).toHaveBeenCalledOnce();
    await app.expectNoCall();
  });

  it('does not speak of the session while Keycloak is only away for a moment', async () => {
    app = await RealApp.open('/');
    await app.answer(LIST, requestPage(manyRequests(3)));
    await app.press('New', '.rail');
    await app.fail(LIST, 401, 'unauthorized');
    expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
    await app.press('Try again');
    await app.answer(LIST, requestPage(manyRequests(3)));
    expect(app.all('article')).toHaveLength(3);
  });

  describe('search', () => {
    beforeEach(async () => {
      app = await RealApp.open('/');
      await app.answer(LIST, requestPage(manyRequests(3)));
    });

    it('waits until the user stops typing, then asks once', async () => {
      await app.fill('#q', 'da');
      await new Promise((resolve) => setTimeout(resolve, 200));
      await app.fill('#q', 'dark');
      await new Promise((resolve) => setTimeout(resolve, 200));
      app.backend.verify();
      expect(app.router.url).toBe('/');
      const items = [feedbackRequest({ title: 'Dark mode', description: 'Make it dark.' })];
      expect(query(await app.answer(LIST, requestPage(items)))).toMatchObject({ q: 'dark' });
      expect(app.router.url).toBe('/?q=dark');
      expect(app.texts('mark')).toEqual(['Dark', 'dark']);
    });

    it('takes the typed text along when a filter is quicker', async () => {
      await app.fill('#q', 'dark');
      await app.press('Bug', '.rail');
      expect(app.router.url).toBe('/?category=c1&q=dark');
      await app.answer(LIST, requestPage([]));
      await new Promise((resolve) => setTimeout(resolve, 350));
      await app.expectNoCall();
    });

    it('takes the typed text along when a page number is quicker', async () => {
      await app.press('Bug', '.rail');
      await app.answer('GET /api/requests', requestPage(manyRequests(10), { total: 30 }));
      await app.fill('#q', 'dark');
      await app.press('Page 2');
      // The numbers belong to the old list, so the new one starts at its first page.
      expect(app.router.url).toBe('/?category=c1&q=dark');
      const { request } = await app.answer('GET /api/requests', requestPage([]));
      expect(request.params.get('q')).toBe('dark');
      expect(search()).toBe('dark');
      await new Promise((resolve) => setTimeout(resolve, 350));
      await app.expectNoCall();
    });

    it('is empty after "Clear", also when the text was typed just before', async () => {
      await app.press('Bug', '.rail');
      await app.answer('GET /api/requests', requestPage([]));
      await app.fill('#q', 'dark');
      await app.press('Clear search and filters');
      expect(app.router.url).toBe('/');
      expect(search()).toBe('');
      await app.answer('GET /api/requests', requestPage([]));
      await new Promise((resolve) => setTimeout(resolve, 350));
      await app.expectNoCall();
    });

    it('is reached with "/", but not while the user writes', async () => {
      const slash = (target: Element | null) => {
        const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
        target?.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(slash(app.find('h1'))).toBe(true);
      expect(document.activeElement?.id).toBe('q');
      expect(slash(app.find('#q'))).toBe(false);
    });

    it('follows the address on "back", and a filter adds a step to go back to', async () => {
      await app.fill('#q', 'dark');
      await app.answer(LIST, requestPage([]));
      await app.press('Bug', '.rail');
      await app.answer(LIST, requestPage([]));
      await app.fill('#q', 'light');
      await app.answer(LIST, requestPage([]));
      expect(app.router.url).toBe('/?category=c1&q=light');
      TestBed.inject(Location).back();
      await app.answer(LIST, requestPage([]));
      expect(app.router.url).toBe('/?q=dark');
      expect(search()).toBe('dark');
    });
  });

  it('forgets the answer for an older view', async () => {
    app = await RealApp.open('/');
    const old = await app.call(LIST);
    await app.press('Bug', '.rail');
    await app.answer(LIST, requestPage([feedbackRequest({ title: 'A bug' })]));
    expect(old.cancelled).toBe(true);
    expect(app.texts('app-request-row h3')).toEqual(['A bug']);
  });

  // On a page in Arabic, an English "Bug (old)" would end in the wrong bracket at the wrong end.
  it('reads what people wrote in its own direction', async () => {
    const category = { id: 'c1', name: 'Bug (old)', nameAr: null };
    const status = { id: 's1', name: 'New (2)', nameAr: null, color: 'blue', progress: 0 } as const;
    app = await RealApp.open('/', {
      open: [feedbackRequest()],
      data: { categories: [category], statuses: [{ ...status, isDefault: true }] },
    });
    await app.answer(LIST, requestPage([feedbackRequest({ category, status })]));
    // The browser puts the "…" of a text that is too long where this direction ends.
    expect(app.find('.item .d')?.getAttribute('dir')).toBe('auto');
    expect(app.find('.col span')?.getAttribute('dir')).toBe('auto');
    expect(app.texts('.item .meta bdi').slice(0, 2)).toEqual(['New (2)', 'Bug (old)']);
    expect(app.texts('.rail bdi')).toEqual(['New (2)', 'Bug (old)']);
    expect(app.texts('.who bdi')).toHaveLength(1);
  });

  it('says each name in the language of the page, without a new load', async () => {
    const categories = [
      // An admin has chosen this word, and has taken the one of "Bug (old)" away.
      { id: 'c1', name: 'Bug', nameAr: 'عطل' },
      { id: 'c2', name: 'Bug (old)', nameAr: null },
    ];
    const planned = {
      id: 's3',
      name: 'Planned',
      nameAr: 'مخطط له',
      color: 'violet',
      progress: 50,
    } as const;
    const roadmap = {
      id: 's7',
      name: 'Roadmap',
      nameAr: null,
      color: 'teal',
      progress: 60,
    } as const;
    const statuses = [planned, roadmap].map((status) => ({ ...status, isDefault: false }));
    app = await RealApp.open('/', { data: { categories, statuses } });
    await app.answer(
      LIST,
      requestPage([
        feedbackRequest({ status: planned, category: categories[0] }),
        feedbackRequest({ id: 'r2', status: roadmap, category: categories[1] }),
      ]),
    );
    const names = () => [app.texts('.rail bdi'), app.texts('.item .meta > bdi, .item .stat bdi')];
    expect(names()).toEqual([
      ['Planned', 'Roadmap', 'Bug', 'Bug (old)'],
      ['Planned', 'Bug', 'Roadmap', 'Bug (old)'],
    ]);

    await app.speak('ar');
    expect(names()).toEqual([
      ['مخطط له', 'Roadmap', 'عطل', 'Bug (old)'],
      ['مخطط له', 'عطل', 'Roadmap', 'Bug (old)'],
    ]);
    // The same data: nothing was loaded again.
    await app.expectNoCall();

    await app.speak('en');
    expect(names()[0]).toEqual(['Planned', 'Roadmap', 'Bug', 'Bug (old)']);
  });

  it('shows on a row what the API says', async () => {
    app = await RealApp.open('/');
    const items = [
      feedbackRequest({ id: 'r7', pinned: true }),
      feedbackRequest({ id: 'r8', author: ALICE, voteCount: 1, commentCount: 0 }),
      feedbackRequest({ id: 'r9', author: null }),
    ];
    await app.answer(LIST, requestPage(items));
    const [first, second, third] = app.all('app-request-row');
    const meta = (row: HTMLElement) =>
      [...(row.querySelector('.meta')?.children ?? [])].map(textOf);
    expect(first.querySelector('a')?.getAttribute('href')).toBe('/requests/r7');
    expect(textOf(first.querySelector('.d'))).toBe(items[0].description);
    expect(meta(first)).toEqual(['Pinned', 'New', 'Bug', 'Bob Miller, 3 days ago']);
    expect(first.classList).toContain('pin');
    expect(textOf(first.querySelector('.cc'))).toBe('11 comment');
    expect(meta(second)).toEqual(['New', 'Bug', 'You, 3 days ago']);
    expect(meta(third)).toEqual(['New', 'Bug', 'Deleted user, 3 days ago']);
    expect(textOf(app.find('.board [role="status"]'))).toBe('3 requests found');
  });

  describe('when there is nothing to show', () => {
    it.each([
      ['/', 'No requests yet'],
      ['/?mine=true', 'You have not submitted anything yet'],
      ['/?q=xyz', 'Nothing matches'],
      ['/?status=s1', 'Nothing matches'],
      ['/?mine=true&category=c1', 'Nothing matches'],
    ])('%s says "%s"', async (url, text) => {
      app = await RealApp.open(url);
      await app.answer(LIST, requestPage([]));
      expect(heading()).toBe(text);
      expect(app.find('.pager')).toBeNull();
    });

    it('clears everything but the sort, and the focus stays in the list', async () => {
      app = await RealApp.open('/?mine=true&q=xyz&category=c1&sort=top');
      await app.answer(LIST, requestPage([]));
      await app.press('Clear search and filters');
      expect(app.router.url).toBe('/?sort=top');
      await app.answer(LIST, requestPage(manyRequests(2)));
      expect(search()).toBe('');
      expect(app.focused).toBe('Requests');
    });

    it('goes to the last page when the page is too high, and leaves no step back to it', async () => {
      app = await RealApp.open('/');
      await app.answer(LIST, requestPage(manyRequests(3)));
      await app.router.navigateByUrl('/?page=9&sort=top');
      await app.answer(LIST, requestPage([], { page: 9, total: 23 }));
      const last = requestPage(manyRequests(3), { page: 3, total: 23 });
      expect(query(await app.answer(LIST, last))).toEqual({ page: '3', sort: 'top' });
      expect(app.router.url).toBe('/?sort=top&page=3');
      TestBed.inject(Location).back();
      await app.answer(LIST, requestPage(manyRequests(3)));
      expect(app.router.url).toBe('/');
    });
  });

  describe('when the call fails', () => {
    it('explains an address that the API refuses, and offers a way out', async () => {
      const settings = { 'list.status': 's1' } as const;
      app = await RealApp.open('/?pageSize=1000&sort=x&q=a', { settings });
      const refused = await app.fail(LIST, 400, 'validation_failed', { pageSize: 'too big' });
      expect(query(refused)).toMatchObject({ pageSize: '1000', sort: 'x' });
      expect(heading()).toBe('This address does not work');
      expect(app.toasts).toEqual([]);
      await app.press('Show all requests');
      expect(app.router.url).toBe('/?status=any');
      await app.answer(LIST, requestPage(manyRequests(2)));
      expect(app.texts('app-request-row')).toHaveLength(2);
      expect(app.focused).toBe('Requests');
    });

    it('tries again, says so when it fails again, and hands the focus over when it works', async () => {
      app = await RealApp.open('/?sort=top');
      await app.fail(LIST, 500);
      expect(heading()).toBe('The board did not load');
      expect(app.toasts).toEqual([]);

      await app.press('Try again');
      expect(app.find('.state .busy')).not.toBeNull();
      await app.fail(LIST, 500);
      expect(app.focused).toBe('Try again');
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);

      await app.press('Try again');
      const works = await app.answer(LIST, requestPage(manyRequests(2)));
      expect(query(works)).toMatchObject({ sort: 'top' });
      expect(app.texts('app-request-row')).toHaveLength(2);
      expect(app.focused).toBe('What should we build next?');
    });

    it('shows the loading state, not the old error, for another view', async () => {
      app = await RealApp.open('/');
      await app.fail(LIST, 500);
      await app.press('Bug', '.rail');
      expect(app.find('.state')).toBeNull();
      expect(app.all('.sk').length).toBeGreaterThan(0);
    });
  });

  it('keeps the rows while the next page loads, and moves the focus to the list', async () => {
    app = await RealApp.open('/');
    await app.answer(LIST, requestPage(manyRequests(10), { total: 23 }));
    expect(app.texts('.pager button')).toEqual(['1', '2', '3']);
    await app.press('Page 3');
    expect(app.texts('app-request-row')).toHaveLength(10);
    expect(app.focused).toBe('Requests');
    const next = requestPage(manyRequests(3), { page: 3, total: 23 });
    expect(query(await app.answer(LIST, next))).toMatchObject({ page: '3' });
    expect(app.texts('app-request-row')).toHaveLength(3);
    expect(app.texts('.pager .soft')).toEqual(['21 to 23 of 23']);
  });

  it('keeps the focus on a title whose row moves when the board loads again', async () => {
    app = await RealApp.open('/');
    const [one, two, three] = manyRequests(3);
    await app.answer(LIST, requestPage([one, two, three]));
    for (const items of [
      [three, one, two],
      [two, three, one],
    ]) {
      const title = app.control(three.title, '.item');
      title.focus();
      TestBed.inject(RequestsApi).triage('r3', { pinned: true }).subscribe();
      await app.answer('PATCH /api/admin/requests/r3', three);
      await app.answerBoard(requestPage(items));
      expect(app.texts('.item h3')).toEqual(items.map(({ title }) => title));
      expect(document.activeElement).toBe(title);
    }
    // The user has gone on to another place meanwhile.
    const box = app.find('#q')!;
    box.focus();
    TestBed.inject(RequestsApi).triage('r3', { pinned: false }).subscribe();
    await app.answer('PATCH /api/admin/requests/r3', three);
    await app.answerBoard(requestPage([one, two, three]));
    expect(document.activeElement).toBe(box);
  });

  it('keeps the focus on a column of the chart that moves', async () => {
    const [one, two, three] = manyRequests(3);
    app = await RealApp.open('/', { open: [one, two, three] });
    await app.answer(LIST, requestPage([one, two, three]));
    // Only some of the columns are moved, and each of them can have the focus.
    for (const id of ['r1', 'r2', 'r3']) {
      for (const order of [
        [three, one, two],
        [two, three, one],
        [one, two, three],
      ]) {
        const column = app.find(`.col[data-k="${id}"]`)!;
        column.focus();
        TestBed.inject(RequestsApi).triage('r1', { pinned: true }).subscribe();
        await app.answer('PATCH /api/admin/requests/r1', one);
        await app.answerBoard(requestPage([one, two, three]), requestPage(order));
        expect(app.all('.col').map(({ dataset }) => dataset['k'])).toEqual(
          order.map((request) => request.id),
        );
        expect(document.activeElement).toBe(column);
      }
    }
  });

  it('moves the focus to the heading when the focused column leaves the chart', async () => {
    const [one, two, three] = manyRequests(3);
    app = await RealApp.open('/', { open: [one, two, three] });
    await app.answer(LIST, requestPage([one, two, three]));
    app.find('.col[data-k="r2"]')!.focus();
    TestBed.inject(RequestsApi).triage('r1', { pinned: true }).subscribe();
    await app.answer('PATCH /api/admin/requests/r1', one);
    await app.answerBoard(requestPage([one, two, three]), requestPage([one, three]));
    expect(app.focused).toBe('What should we build next?');
  });

  it('lets the rows slide to their new places', async () => {
    app = await RealApp.open('/');
    await app.answer(LIST, requestPage(manyRequests(2)));
    const animate = vi.spyOn(Element.prototype, 'animate');
    reducedMotion.on = false;
    await app.fill('#sort', 'top', 'change');
    await app.answer(LIST, requestPage(manyRequests(3)));
    reducedMotion.on = true;
    // jsdom has no layout, so the two old rows do not move. The third one is new.
    expect(animate.mock.contexts).toEqual([app.all('app-request-row')[2]]);
    animate.mockRestore();
  });

  it('shows the number of open requests and the five most voted, whatever is pinned', async () => {
    const open = [
      feedbackRequest({ id: 'p', title: 'Pinned', pinned: true, voteCount: 0 }),
      ...[9, 8, 6, 5, 3, 2].map((voteCount) =>
        feedbackRequest({ id: `v${voteCount}`, title: `With ${voteCount}`, voteCount }),
      ),
    ];
    app = await RealApp.open('/', { open });
    expect(textOf(app.find('.pitch p'))).toMatch(/^7 requests are open\./);
    expect(app.texts('.col b')).toEqual(['9', '8', '6', '5', '3']);
    expect(app.texts('.col .sr')).toEqual([9, 8, 6, 5, 3].map((n) => `${n} votes`));
    expect(app.find('.col')?.getAttribute('href')).toBe('/requests/v9');
    const heights = app.all('.col').map(({ style }) => style.height);
    expect(heights).toEqual(['250px', '234px', '201px', '185px', '153px']);
  });
});
