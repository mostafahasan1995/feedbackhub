import { bootstrapData } from '../../testing/bootstrap-data';
import { RealApp, textOf } from '../../testing/real-app';
import { AdminItem } from './list-store';

const CATEGORIES = 'GET /api/admin/categories';
const STATUSES = 'GET /api/admin/statuses';
const BOOTSTRAP = 'GET /api/bootstrap';

const bug: AdminItem = { id: 'c1', name: 'Bug', nameAr: 'خطأ', isActive: true, requestCount: 2 };
const idea: AdminItem = { id: 'c2', name: 'Idea', nameAr: null, isActive: true, requestCount: 0 };
const old: AdminItem = { id: 'c3', name: 'Old', nameAr: null, isActive: false, requestCount: 1 };
const fresh: AdminItem = {
  id: 's1',
  name: 'New',
  nameAr: 'جديد',
  isActive: true,
  requestCount: 1,
  color: 'blue',
  progress: 0,
  isDefault: true,
};
const planned: AdminItem = {
  ...fresh,
  id: 's2',
  name: 'Planned',
  nameAr: 'مخطط له',
  color: 'violet',
  progress: 50,
  isDefault: false,
};
const declined: AdminItem = {
  ...planned,
  id: 's3',
  name: 'Declined',
  nameAr: 'مرفوض',
  progress: null,
};

describe('Categories and statuses', () => {
  let app: RealApp;

  async function open(categories = [bug, idea, old], statuses = [fresh, planned, declined]) {
    app = await RealApp.open('/admin', { roles: ['admin'] });
    await app.answer(CATEGORIES, categories);
    await app.answer(STATUSES, statuses);
  }
  const list = 'app-admin-list:first-child';
  const names = (within = list) =>
    app
      .all(`${within} li`)
      .map(
        (row) =>
          row.querySelector<HTMLInputElement>('input.in')?.value ??
          textOf(row.querySelector('.off')),
      );
  const input = (id: string) => app.find<HTMLInputElement>(`#${id}`)!;
  const errorOf = (id: string) => textOf(app.find(`#${id}-error`));
  /** Answers the change, the new list, and the question of the app for its own new values. */
  async function saved(call: string, items: AdminItem[], again = CATEGORIES) {
    const { request } = await app.answer(call, call.startsWith('DELETE') ? null : {});
    await app.answer(again, items);
    await app.answer(BOOTSTRAP, bootstrapData());
    return request.body;
  }

  it('is the first page of "Admin"', async () => {
    await open();
    expect(app.router.url).toBe('/admin/lists');
    expect(app.control('Categories and statuses', '.tabs').getAttribute('aria-current')).toBe(
      'page',
    );
    expect(app.texts('.set > div h2')).toEqual(['Categories', 'Statuses']);
    expect(names()).toEqual(['Bug', 'Idea', 'Old']);
    expect(app.texts(`${list} .n`)).toEqual(['2 requests', '0 requests', '1 request']);
    expect(app.texts(`${list} bdi`)).toEqual(['Old']);
  });

  // The admin edits both: one that follows the language would be saved in the wrong place.
  it.each(['en', 'ar'] as const)(
    'shows both names of every row on the page in "%s"',
    async (language) => {
      const question: AdminItem = { ...old, name: 'Question', nameAr: 'سؤال' };
      await open([bug, idea, question, { ...old, id: 'c4' }]);
      await app.speak(language);
      expect(names()).toEqual(['Bug', 'Idea', 'Question', 'Old']);
      expect(names('app-admin-list:last-child')).toEqual(['New', 'Planned', 'Declined']);
      expect(['c1', 'c2'].map((id) => input(`name-ar-${id}`).value)).toEqual(['خطأ', '']);
      expect(input('name-ar-s2').value).toBe('مخطط له');
      // The retired ones have no fields.
      expect(app.texts('[data-k="c3"] .off')).toEqual(['Question', 'سؤال']);
      expect(app.texts('[data-k="c4"] .off')).toEqual(['Old']);
      // Another text than the page: it says its own language and direction.
      for (const field of [
        input('name-ar-c2'),
        app.all('[data-k="c3"] .off')[1],
        input('add-ar-categories'),
      ])
        expect([field.dir, field.lang]).toEqual(['rtl', 'ar']);
      expect(app.find('#up-c2')?.getAttribute('aria-label')).toContain('Idea');
      expect(app.find('#up-s2')?.getAttribute('aria-label')).toContain('Planned');
    },
  );

  describe('the Arabic name', () => {
    const ADD = 'POST /api/admin/categories';
    const PATCH = 'PATCH /api/admin/categories/c2';

    it('comes with a new one, and both fields are empty again', async () => {
      await open();
      await app.fill('#add-categories', 'Praise');
      await app.fill('#add-ar-categories', ' مديح ');
      await app.press('Add', list);
      const praise = { ...idea, id: 'c4', name: 'Praise', nameAr: 'مديح' };
      const body = await saved(ADD, [bug, idea, old, praise]);
      expect(body).toEqual({ name: 'Praise', nameAr: 'مديح' });
      expect(input('name-ar-c4').value).toBe('مديح');
      expect([input('add-categories').value, input('add-ar-categories').value]).toEqual(['', '']);
    });

    it('keeps what is written during the call, and what failed', async () => {
      await open();
      await app.fill('#add-categories', 'Praise');
      await app.fill('#add-ar-categories', 'مديح');
      await app.press('Add', list);
      await app.fill('#add-ar-categories', 'شكر');
      await saved(ADD, [bug]);
      expect([input('add-categories').value, input('add-ar-categories').value]).toEqual([
        '',
        'شكر',
      ]);
      await app.fill('#add-categories', 'Thanks');
      await app.press('Add', list);
      await app.fail(ADD, 500);
      expect([input('add-categories').value, input('add-ar-categories').value]).toEqual([
        'Thanks',
        'شكر',
      ]);
      expect(errorOf('add-categories')).toBe('Not added yet. Try again.');
      expect(errorOf('add-ar-categories')).toBe('');
    });

    it('comes with a new status too', async () => {
      await open();
      await app.fill('#add-statuses', 'Later');
      await app.fill('#add-ar-statuses', 'لاحقًا');
      await app.press('Add', 'app-admin-list:last-child');
      const body = await saved('POST /api/admin/statuses', [fresh], STATUSES);
      expect(body).toEqual({ name: 'Later', nameAr: 'لاحقًا', color: 'grey', progress: 0 });
    });

    it.each<[string, number, string, string]>([
      ['is used since a moment', 409, 'name_ar_taken', 'That Arabic name is already used.'],
      ['cannot be seen', 400, 'validation_failed', 'Write an Arabic name that people can see.'],
    ])('has the message when the API says that it %s', async (_name, status, code, message) => {
      await open();
      await app.fill('#add-categories', 'Praise');
      // A sign without a picture. The page sends it, and the API decides.
      await app.fill('#add-ar-categories', '\u200f');
      await app.press('Add', list);
      await app.fail(ADD, status, code, status === 400 ? { nameAr: 'must be a text' } : {});
      if (status === 409) await app.answer(CATEGORIES, [bug, idea, old]);
      expect([errorOf('add-categories'), errorOf('add-ar-categories')]).toEqual(['', message]);
      expect(input('add-ar-categories').getAttribute('aria-invalid')).toBe('true');
      expect(input('add-categories').value).toBe('Praise');
    });

    it('has a field that says what it is for and what is wrong', async () => {
      await open();
      const field = input('add-ar-categories');
      expect([field.placeholder, input('name-ar-c2').placeholder]).toEqual([
        'Arabic name',
        'Arabic name',
      ]);
      expect(field.getAttribute('aria-invalid')).toBeNull();
      await app.fill('#add-categories', 'Praise');
      await app.fill('#add-ar-categories', 'خطأ');
      await app.press('Add', list);
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(textOf(document.getElementById(field.getAttribute('aria-describedby')!))).toBe(
        'That Arabic name is already used.',
      );
      expect(input('add-categories').getAttribute('aria-invalid')).toBeNull();
    });

    it('is no duplicate of itself', async () => {
      await open();
      await app.fill('#name-ar-c1', 'خطأ', 'change');
      expect(errorOf('name-ar-c1')).toBe('');
      await app.expectNoCall();
    });

    it('is saved alone, and an empty field removes it', async () => {
      await open();
      expect(textOf(app.find('label[for="name-ar-c2"]'))).toBe('Arabic name of Idea');
      expect(textOf(app.find('label[for="add-ar-statuses"]'))).toBe(
        'Arabic name of the new status',
      );
      await app.fill('#name-ar-c2', ' فكرة ', 'change');
      const named = { ...idea, nameAr: 'فكرة' };
      expect(await saved(PATCH, [bug, named, old])).toEqual({ nameAr: 'فكرة' });
      expect(input('name-ar-c2').value).toBe('فكرة');
      expect(app.toasts).toEqual(['Saved']);
      await app.fill('#name-ar-c2', ' ', 'change');
      expect(await saved(PATCH, [bug, idea, old])).toEqual({ nameAr: null });
      expect(input('name-ar-c2').value).toBe('');
      // Nothing before and nothing now.
      await app.fill('#name-ar-c2', '  ', 'change');
      await app.expectNoCall();
    });

    it.each([
      ['خطأ', 'That Arabic name is already used.'],
      ['CAFE\u0301', 'That Arabic name is already used.'],
      ['ش'.repeat(25), 'Use up to 24 characters.'],
    ])('is refused with its own message: "%s"', async (text, message) => {
      await open([bug, idea, { ...old, nameAr: 'Caf\u00e9' }]);
      await app.fill('#add-categories', 'Praise');
      await app.fill('#add-ar-categories', text);
      await app.press('Add', list);
      expect([errorOf('add-categories'), errorOf('add-ar-categories')]).toEqual(['', message]);
      expect(document.activeElement).toBe(input('add-ar-categories'));
      await app.fill('#add-ar-categories', 'مديح');
      expect(errorOf('add-ar-categories')).toBe('');
      await app.fill('#name-ar-c2', text, 'change');
      expect([errorOf('name-c2'), errorOf('name-ar-c2')]).toEqual(['', message]);
      await app.expectNoCall();
    });

    it('is refused together with the name, and the focus goes to the first', async () => {
      await open();
      await app.fill('#add-ar-categories', 'خطأ');
      await app.press('Add', list);
      expect([errorOf('add-categories'), errorOf('add-ar-categories')]).toEqual([
        'Enter a name first.',
        'That Arabic name is already used.',
      ]);
      expect(document.activeElement).toBe(input('add-categories'));
      await app.expectNoCall();
    });

    // "Old" is the English name of another row.
    it.each(['Idea', 'Old'])('may be the same as an English name: "%s"', async (nameAr) => {
      await open();
      await app.fill('#name-ar-c2', nameAr, 'change');
      expect(errorOf('name-ar-c2')).toBe('');
      expect(await saved(PATCH, [bug, { ...idea, nameAr }, old])).toEqual({ nameAr });
    });

    it('stays in its field when it did not arrive', async () => {
      await open();
      await app.fill('#name-ar-c2', 'فكرة', 'change');
      await app.fail(PATCH, 500);
      expect(input('name-ar-c2').value).toBe('فكرة');
      expect([errorOf('name-c2'), errorOf('name-ar-c2')]).toEqual([
        '',
        'Not saved yet. Press Enter to try again.',
      ]);
    });

    it.each(['{{name}}', 'constructor', '<b>x</b>'])('takes "%s" as it is', async (text) => {
      await open();
      await app.fill('#name-ar-c2', text, 'change');
      expect(await saved(PATCH, [bug, { ...idea, nameAr: text }, old])).toEqual({ nameAr: text });
      expect(input('name-ar-c2').value).toBe(text);
    });

    // The whole way of a new category: from the admin's page into the form of a request.
    it('is in the form at once, and follows the language without a new load', async () => {
      await open();
      await app.fill('#add-categories', 'Praise');
      await app.fill('#add-ar-categories', 'مديح');
      await app.press('Add', list);
      await app.answer(ADD, {});
      const praise = { ...idea, id: 'c4', name: 'Praise', nameAr: 'مديح' };
      await app.answer(CATEGORIES, [bug, idea, old, praise]);
      const categories = [bug, idea, praise].map(({ id, name, nameAr }) => ({ id, name, nameAr }));
      await app.answer(BOOTSTRAP, { ...bootstrapData(), categories });
      await app.press('New request', '.top');
      expect(app.texts('dialog .chips bdi')).toEqual(['Bug', 'Idea', 'Praise']);
      await app.speak('ar');
      expect(app.texts('dialog .chips bdi')).toEqual(['خطأ', 'Idea', 'مديح']);
      await app.speak('en');
      expect(app.texts('dialog .chips bdi')).toEqual(['Bug', 'Idea', 'Praise']);
      await app.expectNoCall();
    });
  });

  it('loads each list on its own, and tries again', async () => {
    app = await RealApp.open('/admin/lists', { roles: ['admin'] });
    expect(app.texts('main [role="status"]')).toEqual(['Loading the list', 'Loading the list']);
    await app.answer(STATUSES, [fresh]);
    await app.fail(CATEGORIES, 500);
    expect(textOf(app.find(`${list} app-state h2, ${list} app-state h3`))).toBe(
      'The list did not load',
    );
    expect(names('app-admin-list:last-child')).toEqual(['New']);
    await app.press('Try again');
    await app.answer(CATEGORIES, [bug]);
    expect(names()).toEqual(['Bug']);
    expect(app.focused).toBe('Admin');
  });

  it('adds one, and is ready for the next', async () => {
    await open();
    input('add-categories').focus();
    await app.fill('#add-categories', ' Praise ');
    await app.press('Add', list);
    const praise = { ...idea, id: 'c4', name: 'Praise', nameAr: null };
    expect(await saved('POST /api/admin/categories', [bug, idea, old, praise])).toEqual({
      name: 'Praise',
    });
    expect(names()).toEqual(['Bug', 'Idea', 'Old', 'Praise']);
    expect(input('add-categories').value).toBe('');
    expect(app.toasts).toEqual(['Added']);
  });

  it('gives a new status a colour and a progress', async () => {
    await open();
    await app.fill('#add-statuses', 'Later');
    await app.press('Add', 'app-admin-list:last-child');
    const body = await saved('POST /api/admin/statuses', [fresh], STATUSES);
    expect(body).toEqual({ name: 'Later', color: 'grey', progress: 0 });
  });

  it('keeps the next name that is written during the call, and a name that failed', async () => {
    await open();
    await app.fill('#add-categories', 'Praise');
    await app.press('Add', list);
    await app.press('Add', list);
    await app.fill('#add-categories', 'Another');
    await saved('POST /api/admin/categories', [bug]);
    expect(input('add-categories').value).toBe('Another');
    // The second press did not wait in the queue.
    await app.expectNoCall();
    await app.press('Add', list);
    await app.fail('POST /api/admin/categories', 500);
    expect(input('add-categories').value).toBe('Another');
    expect(errorOf('add-categories')).toBe('Not added yet. Try again.');
  });

  it.each([
    [' ', 'Enter a name first.'],
    ['bUG', 'That name is already used.'],
    ['old', 'That name is already used.'],
    ['x'.repeat(25), 'Use up to 24 characters.'],
  ])('does not add or rename to "%s"', async (name, message) => {
    await open();
    await app.fill('#add-categories', name);
    await app.press('Add', list);
    expect(errorOf('add-categories')).toBe(message);
    expect(document.activeElement).toBe(input('add-categories'));
    await app.fill('#name-c2', name, 'change');
    expect(errorOf('name-c2')).toBe(message);
    await app.expectNoCall();
  });

  it.each(['{{name}}', '{{ title }}', '<b>x</b>', 'BUG'])('renames to "%s"', async (name) => {
    await open();
    await app.fill('#name-c1', name, 'change');
    expect(await saved('PATCH /api/admin/categories/c1', [{ ...bug, name }])).toEqual({ name });
    expect(input('name-c1').value).toBe(name);
    expect(textOf(app.find('label[for="name-c1"]'))).toBe(`Name of ${name}`);
  });

  it('keeps a new name that did not arrive', async () => {
    await open();
    await app.fill('#name-c1', 'Fault', 'change');
    await app.fail('PATCH /api/admin/categories/c1', 500);
    expect(input('name-c1').value).toBe('Fault');
    expect(errorOf('name-c1')).toBe('Not saved yet. Press Enter to try again.');
    expect(errorOf('name-c2')).toBe('');
    expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
  });

  it('moves a row at once, and the focus stays on its button', async () => {
    await open();
    await app.press('Move Old up');
    expect(names()).toEqual(['Bug', 'Old', 'Idea']);
    expect(document.activeElement?.id).toBe('up-c3');
    await app.press('Move Old up');
    expect(names()).toEqual(['Old', 'Bug', 'Idea']);
    // The first row cannot go higher.
    expect(document.activeElement?.id).toBe('down-c3');
    const put = 'PUT /api/admin/categories/order';
    const first = await app.answer(put, {});
    expect(first.request.body).toEqual({ ids: ['c1', 'c3', 'c2'] });
    await app.answer(CATEGORIES, [bug, old, idea]);
    expect(names()).toEqual(['Old', 'Bug', 'Idea']);
    const second = await app.answer(put, {});
    expect(second.request.body).toEqual({ ids: ['c3', 'c1', 'c2'] });
    await app.answer(CATEGORIES, [old, bug, idea]);
    expect(names()).toEqual(['Old', 'Bug', 'Idea']);
  });

  it('counts every press, also before the page has drawn the last one', async () => {
    await open();
    const up = app.control('Move Old up');
    up.click();
    up.click();
    // The row is the first one now, also if the page does not show it yet.
    up.click();
    await app.settled();
    expect(names()).toEqual(['Old', 'Bug', 'Idea']);
    const put = 'PUT /api/admin/categories/order';
    expect(await saved(put, [bug, old, idea])).toEqual({ ids: ['c1', 'c3', 'c2'] });
    expect(await saved(put, [old, bug, idea])).toEqual({ ids: ['c3', 'c1', 'c2'] });
    await app.expectNoCall();
  });

  describe('a move', () => {
    const PUT = 'PUT /api/admin/categories/order';
    const order = async (items: AdminItem[]) =>
      ((await saved(PUT, items)) as { ids: string[] }).ids;

    it('after a delete that is still running does not send the deleted one', async () => {
      await open();
      await app.press('Delete Idea');
      await app.press('Delete category');
      await app.press('Move Old up');
      await saved('DELETE /api/admin/categories/c2', [bug, old]);
      expect(names()).toEqual(['Bug', 'Old']);
      // Above "Idea" was the wish, so "Old" stays below "Bug".
      expect(await order([bug, old])).toEqual(['c1', 'c3']);
      expect(app.toasts).toEqual(['Deleted', 'Saved']);
    });

    it('after an "Add" that is still running leaves the new one at the end', async () => {
      await open();
      await app.fill('#add-categories', 'Praise');
      await app.press('Add', list);
      await app.press('Move Old up');
      const praise = { ...idea, id: 'c4', name: 'Praise', nameAr: null };
      await saved('POST /api/admin/categories', [bug, idea, old, praise]);
      expect(names()).toEqual(['Bug', 'Old', 'Idea', 'Praise']);
      expect(await order([bug, old, idea, praise])).toEqual(['c1', 'c3', 'c2', 'c4']);
    });

    it.each([
      ['Move Old up', 'up-c3'],
      ['Move Bug down', 'down-c1'],
    ])('that fails keeps the focus: %s', async (name, id) => {
      await open();
      await app.press(name);
      expect(document.activeElement?.id).toBe(id);
      await app.fail(PUT, 500);
      expect(names()).toEqual(['Bug', 'Idea', 'Old']);
      expect(document.activeElement?.id).toBe(id);
    });

    it('that fails goes to the other button when its own is off again', async () => {
      await open([bug, idea]);
      await app.press('Move Idea up');
      expect(document.activeElement?.id).toBe('down-c2');
      await app.fail(PUT, 500);
      expect(document.activeElement?.id).toBe('up-c2');
    });

    // The browser moves only one of the two rows, and the focus must stay in both.
    it.each(['Restore Old', 'Retire Idea'])(
      'that fails keeps the focus on a button that the admin went on to: %s',
      async (name) => {
        await open();
        await app.press('Move Old up');
        const button = app.control(name);
        button.focus();
        await app.fail(PUT, 500);
        expect(names()).toEqual(['Bug', 'Idea', 'Old']);
        expect(document.activeElement).toBe(button);
      },
    );

    it('that fails does not take the focus from another place', async () => {
      await open();
      await app.press('Move Old up');
      input('add-categories').focus();
      await app.fail(PUT, 500);
      expect(document.activeElement).toBe(input('add-categories'));
    });
  });

  it('keeps the last category in use, and says why', async () => {
    await open([{ ...bug, requestCount: 0 }, old]);
    const why = 'This is the last category in use. Without it nobody could submit a request.';
    await app.press('Retire Bug');
    await app.fail('PATCH /api/admin/categories/c1', 409, 'last_category');
    await app.answer(CATEGORIES, [{ ...bug, requestCount: 0 }, old]);
    expect(app.toasts).toEqual([why]);
    expect(app.texts(`${list} .off`)).toEqual(['Old']);
    expect(document.activeElement).toBe(app.control('Retire Bug'));

    await app.press('Delete Bug');
    await app.press('Delete category');
    await app.fail('DELETE /api/admin/categories/c1', 409, 'last_category');
    await app.answer(CATEGORIES, [{ ...bug, requestCount: 0 }, old]);
    expect(names()).toEqual(['Bug', 'Old']);
    expect(app.toasts).not.toContain(
      'Someone changed the list in the meantime. Here is the new one.',
    );
    await app.expectNoCall();
  });

  it('takes a row away that somebody else has deleted', async () => {
    await open();
    await app.press('Retire Idea');
    await app.fail('PATCH /api/admin/categories/c2', 404, 'not_found');
    await app.answer(CATEGORIES, [bug, old]);
    expect(names()).toEqual(['Bug', 'Old']);
    expect(app.toasts).toHaveLength(1);
  });

  it('finds a used name also when it is written with other characters', async () => {
    await open([{ ...bug, name: 'Caf\u00e9' }, idea]);
    await app.fill('#name-c2', 'CAFE\u0301', 'change');
    expect(errorOf('name-c2')).toBe('That name is already used.');
    await app.expectNoCall();
  });

  it('keeps a progress that did not arrive', async () => {
    await open();
    await app.fill('#progress-s2', '60', 'change');
    await app.fail('PATCH /api/admin/statuses/s2', 500);
    expect(input('progress-s2').value).toBe('60');
    expect(errorOf('progress-s2')).toBe('Not saved yet. Press Enter to try again.');
    expect(errorOf('name-s2')).toBe('');
  });

  it('moves back when the call fails, and shows what somebody else has changed', async () => {
    await open();
    await app.press('Move Idea up');
    await app.fail('PUT /api/admin/categories/order', 500);
    expect(names()).toEqual(['Bug', 'Idea', 'Old']);
    await app.press('Move Idea up');
    await app.fail('PUT /api/admin/categories/order', 409);
    await app.answer(CATEGORIES, [bug, idea]);
    expect(names()).toEqual(['Bug', 'Idea']);
    expect(app.toasts).toContain('Someone changed the list in the meantime. Here is the new one.');
  });

  it('retires and restores, and the button keeps the focus', async () => {
    await open();
    await app.press('Retire Bug');
    expect(app.texts(`${list} .off`)).toEqual(['Bug', 'خطأ', 'Old']);
    expect(document.activeElement).toBe(app.control('Restore Bug'));
    const retired = { ...bug, isActive: false };
    expect(await saved('PATCH /api/admin/categories/c1', [retired, idea, old])).toEqual({
      isActive: false,
    });
    expect(app.toasts).toEqual(['Retired']);
    await app.press('Restore Bug');
    expect(await saved('PATCH /api/admin/categories/c1', [bug, idea, old])).toEqual({
      isActive: true,
    });
  });

  describe('delete', () => {
    const DELETE = 'DELETE /api/admin/categories/c2';
    const question = () => app.find<HTMLDialogElement>(`${list} dialog`)!;

    it('is offered only for one that no request uses, and asks first', async () => {
      await open([bug, idea, old], [{ ...fresh, requestCount: 0 }]);
      expect(app.texts('main .link.red')).toEqual(['Delete']);
      await app.press('Delete Idea');
      expect(question().open).toBe(true);
      expect(textOf(question().querySelector('h2'))).toBe('Delete this category?');
      expect(app.focused).toBe('Cancel');
      await app.press('Cancel', list);
      expect(question().open).toBe(false);
      expect(document.activeElement).toBe(app.control('Delete Idea'));
      await app.expectNoCall();
    });

    it('is sent once, and the question stays until the answer', async () => {
      await open();
      await app.press('Delete Idea');
      app.control('Delete category').click();
      expect(app.escape()).toBe(true);
      await app.press('Delete category');
      await app.press('Cancel', list);
      expect(question().open).toBe(true);
      await saved(DELETE, [bug, old]);
      expect(question().open).toBe(false);
      expect(names()).toEqual(['Bug', 'Old']);
      expect(app.toasts).toEqual(['Deleted']);
      // The row is gone with its button.
      expect(app.focused).toBe('Categories');
      // The second press did not wait in the queue.
      await app.expectNoCall();
    });

    it('closes the question when it fails, and can be tried again', async () => {
      await open();
      await app.press('Delete Idea');
      await app.press('Delete category');
      await app.fail(DELETE, 500);
      expect(question().open).toBe(false);
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
      expect(document.activeElement).toBe(app.control('Delete Idea'));
      await app.press('Delete Idea');
      await app.press('Delete category');
      await saved(DELETE, [bug, old]);
    });

    it('shows the new number when a request came in between', async () => {
      await open();
      await app.press('Delete Idea');
      await app.press('Delete category');
      await app.fail(DELETE, 409, 'in_use');
      await app.answer(CATEGORIES, [bug, { ...idea, requestCount: 1 }, old]);
      expect(question().open).toBe(false);
      expect(app.texts(`${list} .n`)).toEqual(['2 requests', '1 request', '1 request']);
      expect(app.toasts).toContain(
        'Someone changed the list in the meantime. Here is the new one.',
      );
    });

    it('asks about a status in its own words', async () => {
      await open([bug], [fresh, { ...planned, requestCount: 0 }]);
      await app.press('Delete Planned');
      await app.press('Delete status');
      await saved('DELETE /api/admin/statuses/s2', [fresh], STATUSES);
      expect(names('app-admin-list:last-child')).toEqual(['New']);
    });
  });

  it('moves the default, which has no "Retire"', async () => {
    await open();
    const row = (id: string) => app.find(`[data-k="${id}"]`)!;
    expect(row('s1').textContent).toContain('Default');
    expect(row('s1').textContent).not.toContain('Retire');
    await app.press('Make default: Planned');
    expect(document.activeElement?.id).toBe('name-s2');
    const body = await saved(
      'PATCH /api/admin/statuses/s2',
      [
        { ...fresh, isDefault: false },
        { ...planned, isDefault: true },
      ],
      STATUSES,
    );
    expect(body).toEqual({ isDefault: true });
    expect(row('s2').textContent).not.toContain('Retire');
    expect(row('s1').textContent).toContain('Retire');
  });

  it('changes the colour and the progress of a status', async () => {
    await open();
    const patch = 'PATCH /api/admin/statuses/s2';
    const pip = () => app.find('[data-k="s2"] .pip')!;
    await app.fill('#color-s2', 'pink', 'change');
    expect(pip().getAttribute('style')).toContain('--st-pink');
    const pink = { ...planned, color: 'pink' as const };
    expect(await saved(patch, [pink], STATUSES)).toEqual({ color: 'pink' });
    await app.fill('#progress-s2', '', 'change');
    expect(pip().classList.contains('no')).toBe(true);
    expect(await saved(patch, [{ ...pink, progress: null }], STATUSES)).toEqual({ progress: null });
    for (const wrong of ['101', '-1', '2.5']) {
      await app.fill('#progress-s2', wrong, 'change');
      expect(errorOf('progress-s2')).toBe('Use 0 to 100, or nothing.');
    }
    await app.expectNoCall();
    await app.fill('#color-s2', 'teal', 'change');
    await app.fail(patch, 500);
    expect(input('color-s2').value).toBe('pink');
  });

  // An empty field means "closed without work", so this must not look like one.
  it('refuses a progress that is no number, and says why', async () => {
    await open();
    await app.fillWithNoNumber('#progress-s2');
    expect(errorOf('progress-s2')).toBe('Use 0 to 100, or nothing.');
    await app.expectNoCall();
    await app.fill('#progress-s2', '60', 'change');
    expect(errorOf('progress-s2')).toBe('');
    const now = { ...planned, progress: 60 };
    expect(await saved('PATCH /api/admin/statuses/s2', [now], STATUSES)).toEqual({ progress: 60 });
  });

  // The value of the field was "" before and is "" now, so the browser tells of no change.
  it('refuses it also in a field that was empty', async () => {
    await open(undefined, [{ ...planned, progress: null }]);
    await app.fillWithNoNumber('#progress-s2', 'blur');
    expect(errorOf('progress-s2')).toBe('Use 0 to 100, or nothing.');
    // The user has cleared it. That is no change either.
    await app.fill('#progress-s2', '', 'blur');
    expect(errorOf('progress-s2')).toBe('');
    await app.expectNoCall();
  });

  it('says so when the new list does not arrive', async () => {
    await open();
    await app.press('Retire Bug');
    await app.answer('PATCH /api/admin/categories/c1', {});
    await app.fail(CATEGORIES, 500);
    await app.fail(CATEGORIES, 500);
    expect(app.page.textContent).toContain('The list did not load');
  });
});
