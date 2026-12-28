import { RealApp, textOf } from '../../testing/real-app';
import { commentPage, feedbackRequest, manyRequests, requestPage } from '../../testing/requests';

const LIST = 'GET /api/requests';
const CREATE = 'POST /api/requests';
/** Its call starts 300 ms after typing, so on a slow machine it would come into these tests. See similar.spec.ts. */
const features = { similarRequests: false };

describe('New request', () => {
  let app: RealApp;

  const dialog = () => app.find<HTMLDialogElement>('app-new-request dialog');
  const field = (name: string) => app.find<HTMLInputElement>(`dialog [data-field="${name}"]`);
  const errors = () => app.texts('dialog .err').filter(Boolean);
  const submit = () => app.press('Submit request');

  async function open(url = '/') {
    app = await RealApp.open(url, {
      data: {
        features,
        categories: [
          { id: 'c1', name: 'Bug', nameAr: 'خطأ' },
          { id: 'c2', name: 'Feature', nameAr: 'ميزة' },
        ],
      },
    });
    if (url.startsWith('/requests')) {
      await app.answer('GET /api/requests/r1', feedbackRequest());
      await app.answer('GET /api/requests/r1/comments', commentPage([]));
    } else await app.answer(LIST, requestPage(manyRequests(2)));
    await app.press('New request', '.top');
  }
  async function fillIn() {
    await app.fill('dialog [data-field="title"]', ' Export to PDF ');
    await app.fill('dialog [data-field="description"]', ' Finance asks for a PDF every month. ');
    app.all('dialog .chips label')[1].click();
    await app.settled();
  }

  it('opens from the header with an empty form and the focus on the title', async () => {
    await open();
    expect(dialog()?.open).toBe(true);
    expect(textOf(dialog()!.querySelector('h2'))).toBe('New request');
    expect(document.activeElement).toBe(field('title'));
    expect(field('title')?.value).toBe('');
    expect(app.texts('dialog .chips bdi')).toEqual(['Bug', 'Feature']);
    expect(errors()).toEqual([]);
  });

  it('says the Arabic names of the categories on the Arabic page', async () => {
    await open();
    expect(app.texts('dialog .chips bdi')).toEqual(['Bug', 'Feature']);
    await app.speak('ar');
    expect(app.texts('dialog .chips bdi')).toEqual(['خطأ', 'ميزة']);
  });

  it('starts with what the user searched for', async () => {
    await open('/?q=dark+mode');
    expect(field('title')?.value).toBe('dark mode');
    expect(app.texts('dialog .hint')).toEqual(['9 of 90']);
  });

  it('opens from the board, also when nothing matches and when it is empty', async () => {
    await open();
    await app.press('Cancel', 'app-new-request');
    await app.press('New request', '.hero');
    expect(dialog()?.open).toBe(true);
    await app.press('Close', 'app-new-request');
    expect(dialog()?.open).toBe(false);
    expect(app.focused).toBe('New request');

    await app.press('Bug', '.rail');
    await app.answer(LIST, requestPage([]));
    await app.press('New request', '.state');
    expect(dialog()?.open).toBe(true);
    await app.press('Cancel', 'app-new-request');
    await app.press('Any category', '.rail');
    await app.answer(LIST, requestPage([]));
    await app.press('New request', '.state');
    expect(dialog()?.open).toBe(true);
  });

  it('names every wrong field and puts the focus on the first', async () => {
    await open();
    await submit();
    expect(errors()).toEqual([
      'Add a few more words so others can find it. At least 8 characters.',
      'Explain what you are trying to do, in at least 20 characters.',
      'Pick the category that fits best.',
    ]);
    expect(document.activeElement).toBe(field('title'));
    const described = field('title')?.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(described.map((id) => textOf(document.getElementById(id)))).toEqual([
      'Add a few more words so others can find it. At least 8 characters.',
      '0 of 90',
    ]);
    expect(field('title')?.getAttribute('aria-invalid')).toBe('true');

    // Spaces do not count, an emoji counts once.
    await app.fill('dialog [data-field="title"]', '   seven 7    ');
    expect(errors()).toHaveLength(3);
    await app.fill('dialog [data-field="title"]', 'Eight 88');
    expect(errors()).toHaveLength(2);
    expect(field('title')?.getAttribute('aria-invalid')).toBeNull();
    await submit();
    expect(document.activeElement).toBe(field('description'));
    await app.fill('dialog [data-field="description"]', '😀'.repeat(19));
    await submit();
    expect(document.activeElement).toBe(field('description'));
    await app.fill('dialog [data-field="description"]', '😀'.repeat(20));
    await submit();
    expect(document.activeElement).toBe(field('categoryId'));
    await app.expectNoCall();
  });

  it('sends the request once, then shows it on the board', async () => {
    await open('/?category=c1');
    await fillIn();
    app.control('Submit request').click();
    app.control('Submit request').click();
    await app.settled();
    expect(app.control('Submit request').getAttribute('aria-disabled')).toBe('true');
    const { request } = await app.answer(CREATE, feedbackRequest(), 201);
    expect(request.body).toEqual({
      title: 'Export to PDF',
      description: 'Finance asks for a PDF every month.',
      categoryId: 'c2',
    });
    expect(dialog()?.open).toBe(false);
    expect(app.toasts).toEqual(['Request submitted']);
    expect(app.router.url).toBe('/');
    const list = await app.answerBoard(requestPage(manyRequests(3)));
    expect(list.request.params.get('sort')).toBe('new');
    expect(list.request.params.has('category')).toBe(false);
    await app.expectNoCall();
  });

  it('loads a board again that shows this view already', async () => {
    await open();
    await fillIn();
    await submit();
    await app.answer(CREATE, feedbackRequest(), 201);
    await app.answerBoard(requestPage(manyRequests(3)));
    expect(app.all('app-request-row')).toHaveLength(3);
    await app.expectNoCall();
  });

  it('shows the newest first, whatever the defaults of the user are', async () => {
    app = await RealApp.open('/', {
      data: { features },
      settings: { 'list.sort': 'top', 'list.status': 's1' },
    });
    await app.answer(LIST, requestPage([]));
    await app.press('New request', '.top');
    await app.fill('dialog [data-field="title"]', 'Export to PDF');
    await app.fill('dialog [data-field="description"]', 'Finance asks for a PDF every month.');
    app.all('dialog .chips label')[0].click();
    await submit();
    await app.answer(CREATE, feedbackRequest(), 201);
    expect(app.router.url).toBe('/?status=any&sort=new');
    await app.answerBoard();
  });

  it('goes to the board from another page, with the focus on its heading', async () => {
    await open('/requests/r1');
    expect(field('title')?.value).toBe('');
    await fillIn();
    await submit();
    await app.answer(CREATE, feedbackRequest(), 201);
    await app.answerBoard();
    expect(app.router.url).toBe('/');
    expect(app.focused).toBe('What should we build next?');
  });

  it('says when the next request is possible, and keeps the text', async () => {
    await open();
    await fillIn();
    await submit();
    await app.fail(CREATE, 429, 'submission_limit_reached', {}, { 'Retry-After': '13000' });
    expect(errors()).toEqual([
      'You have reached the limit for one day. You can submit again in 4 hours.',
    ]);
    expect(app.find('dialog [role="alert"]')?.textContent).toContain('limit');
    expect(field('title')?.value).toBe(' Export to PDF ');
    expect(app.toasts).toEqual([]);
    expect(dialog()?.open).toBe(true);

    await submit();
    await app.fail(CREATE, 503);
    expect(errors()).toEqual(['Something went wrong on our side. Try again in a moment.']);
  });

  it('shows a field that only the API refuses, for example a retired category', async () => {
    await open();
    await fillIn();
    await submit();
    await app.fail(CREATE, 400, 'validation_failed', { categoryId: 'must be in use' });
    expect(errors()).toEqual(['Pick the category that fits best.']);
    expect(document.activeElement).toBe(field('categoryId'));
  });

  // A browser asks the page only once whether Escape may close a dialog. The key itself must stop.
  it('does not let Escape close it while the call runs, wherever the focus is', async () => {
    await open();
    expect(app.escape()).toBe(false);
    expect(dialog()?.getAttribute('closedby')).toBeNull();
    await fillIn();
    app.control('Submit request').click();
    // At once, before the page has drawn that it is busy.
    expect(app.escape()).toBe(true);
    await app.settled();
    expect(app.escape()).toBe(true);
    // For ways to close that are not a key, for example "back" on Android.
    expect(dialog()?.getAttribute('closedby')).toBe('none');
    expect([field('title'), field('description')].map((text) => text?.readOnly)).toEqual([
      true,
      true,
    ]);
    await app.fail(CREATE, 500);
    expect(app.escape()).toBe(false);
    expect(dialog()?.getAttribute('closedby')).toBeNull();
    expect([field('title'), field('description')].map((text) => text?.readOnly)).toEqual([
      false,
      false,
    ]);
  });

  it('holds the category while the call runs', async () => {
    await open();
    await fillIn();
    const group = () => app.find('dialog [role="radiogroup"]')!;
    const chosen = () => app.find<HTMLInputElement>('dialog .chips :checked')?.value;
    const choose = async (index: number) => {
      app.all('dialog .chips label')[index].click();
      await app.settled();
      return chosen();
    };
    expect(chosen()).toBe('c2');
    await submit();
    expect(await choose(0)).toBe('c2');
    expect(group().getAttribute('aria-readonly')).toBe('true');
    await app.fail(CREATE, 500);
    expect(group().getAttribute('aria-readonly')).toBeNull();
    await submit();
    expect((await app.call(CREATE)).request.body).toMatchObject({ categoryId: 'c2' });
  });

  it('can change the category again after an error', async () => {
    await open();
    await fillIn();
    await submit();
    await app.fail(CREATE, 500);
    app.all('dialog .chips label')[0].click();
    await submit();
    expect((await app.call(CREATE)).request.body).toMatchObject({ categoryId: 'c1' });
  });

  it('stays open while the call runs, and starts empty the next time', async () => {
    await open();
    await fillIn();
    await submit();
    const escape = new Event('cancel', { cancelable: true });
    dialog()?.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    await app.press('Cancel', 'app-new-request');
    expect(dialog()?.open).toBe(true);
    await app.fail(CREATE, 500);
    await app.press('Cancel', 'app-new-request');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await app.press('New request', '.top');
    expect(field('title')?.value).toBe('');
    expect(errors()).toEqual([]);
  });
});
