import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { bootstrapData } from '../../testing/bootstrap-data';
import { me } from '../../testing/me';
import { RealApp, textOf } from '../../testing/real-app';
import { requestPage } from '../../testing/requests';
import { Me } from './preferences-store';

const GET = 'GET /api/me';
const NAME = 'PATCH /api/me';
const SETTINGS = 'PATCH /api/me/settings';
const BOOTSTRAP = 'GET /api/bootstrap';

describe('Preferences', () => {
  let app: RealApp;

  async function open(own: Me['own'] = {}, more: Partial<Me> = {}) {
    app = await RealApp.open('/preferences', { settings: { ...me().defaults, ...own } });
    await app.answer(GET, me(own, more));
  }
  const input = (id: string) => app.find<HTMLInputElement>(`#${id}`)!;
  const errorOf = (id: string) => textOf(app.find(`#${id}-error`));
  const originOf = (id: string) => textOf(app.find(`#${id}-origin`));
  const mode = () => document.documentElement.dataset['mode'];
  const click = async (id: string) => {
    input(id).focus();
    input(id).click();
    await app.settled();
  };
  /** Answers the save, and the question of the app for its own new values. */
  async function saved(call: string, answer: Me, bootstrap = bootstrapData()) {
    const { request } = await app.answer(call, answer);
    await app.answer(BOOTSTRAP, bootstrap);
    return request.body;
  }

  it('opens from the account menu', async () => {
    app = await RealApp.open('/');
    app.control('Preferences', '#menu').click();
    await app.settled();
    expect(app.router.url).toBe('/preferences');
    await app.answer(GET, me());
    expect(app.focused).toBe('Preferences');
    await vi.waitFor(() =>
      expect(TestBed.inject(Title).getTitle()).toBe('Preferences · FeedbackHub'),
    );
  });

  it('shows what is loading, then a problem, and tries again', async () => {
    app = await RealApp.open('/preferences');
    expect(textOf(app.find('main [role="status"]'))).toBe('Loading the settings');
    await app.fail(GET, 500);
    expect(textOf(app.find('main h2'))).toBe('The settings did not load');
    await app.press('Try again');
    await app.answer(GET, me());
    expect(app.all('.set')).toHaveLength(5);
    expect(app.focused).toBe('Preferences');
  });

  it('says the Arabic names in the list defaults on the Arabic page', async () => {
    app = await RealApp.open('/preferences', {
      data: {
        categories: [
          { id: 'c1', name: 'Bug', nameAr: 'خطأ' },
          { id: 'c2', name: 'Export C++', nameAr: null },
        ],
      },
    });
    await app.answer(GET, me());
    await app.speak('ar');
    expect(app.texts('#status option')).toEqual(['كل الحالات', '\u2068جديد\u2069']);
    expect(app.texts('#category option')).toEqual([
      'كل الفئات',
      '\u2068خطأ\u2069',
      '\u2068Export C++\u2069',
    ]);
    // The names of the languages are no names of a list.
    expect(app.texts('#language option')).toEqual(['English', 'العربية']);
  });

  it('offers a way back when the start of the app failed', async () => {
    app = await RealApp.open('/preferences', { bootstrapStatus: 500 });
    await app.answer(GET, me({ 'list.status': 's1' }));
    expect(app.texts('main h2')).toEqual(['The settings did not load']);
    await app.press('Try again');
    await app.answer(BOOTSTRAP, bootstrapData());
    expect(input('status').value).toBe('s1');
    expect(app.texts('#status option')).toEqual(['Any status', '\u2068New\u2069']);
    await app.expectNoCall();
  });

  it('shows for each setting whether it is the default or mine', async () => {
    await open({ 'ui.theme': 'dark', 'list.status': null }, {});
    expect(input('theme-dark').checked).toBe(true);
    expect(originOf('theme')).toBe('Yours Use the default');
    expect(originOf('status')).toBe('Yours Use the default');
    for (const id of ['language', 'sort', 'category', 'email'])
      expect(originOf(id), id).toBe('Company default');
    expect(app.control('Use the default for: Theme')).toBeTruthy();
  });

  it.each<[string, string, Me['own'], unknown]>([
    ['language', 'en', { 'ui.language': 'en' }, 'ar'],
    ['sort', 'top', { 'list.sort': 'top' }, 'new'],
    ['status', 's1', { 'list.status': 's1' }, null],
    ['category', 'c1', { 'list.category': 'c1' }, null],
  ])('saves %s = %s, and takes it back', async (id, value, own, ofApp) => {
    const [key] = Object.keys(own);
    const defaults = { ...me().defaults, [key]: ofApp };
    app = await RealApp.open('/preferences');
    await app.answer(GET, me({}, { defaults }));
    await app.fill(`#${id}`, value, 'change');
    expect(originOf(id)).toBe('Yours Use the default');
    expect(await saved(SETTINGS, me(own, { defaults }))).toEqual(own);
    expect(input(id).value).toBe(value);
    expect(app.toasts).toEqual(['Saved']);

    const label = textOf(app.find(`label[for="${id}"]`));
    await app.press(`Use the default for: ${label}`);
    // The app's language is Arabic here, and the page follows it at once.
    const byDefault = id === 'language' ? 'إعداد الشركة' : 'Company default';
    await vi.waitFor(() => expect(originOf(id)).toBe(byDefault));
    // The button is gone. The keyboard goes on at the control.
    expect(document.activeElement).toBe(input(id));
    expect(await saved(SETTINGS, me({}, { defaults }))).toEqual({ [key]: null });
    if (id !== 'language') expect(input(id).value).toBe(ofApp ?? '');
  });

  it.each([
    ['status', 'list.status', 's1'],
    ['category', 'list.category', 'c1'],
  ])('"any" %s is a choice of its own against the default', async (id, key, ofApp) => {
    await open({}, { defaults: { ...me().defaults, [key]: ofApp } });
    expect(input(id).value).toBe(ofApp);
    await app.fill(`#${id}`, '', 'change');
    expect(input(id).value).toBe('');
    expect(originOf(id)).toBe('Yours Use the default');
    const { request } = await app.answer(
      SETTINGS,
      me({ [key]: null }, { defaults: { ...me().defaults, [key]: ofApp } }),
    );
    expect(request.body).toEqual({ [key]: 'any' });
    expect(input(id).value).toBe('');
  });

  it('switches the emails off, and back to the default', async () => {
    await open();
    expect(input('email').checked).toBe(true);
    await click('email');
    const own = { 'notifications.emailOnComment': false };
    expect(await saved(SETTINGS, me(own))).toEqual(own);
    expect(input('email').checked).toBe(false);
    await app.press('Use the default for: Comments on my requests');
    expect(input('email').checked).toBe(true);
    expect(document.activeElement).toBe(input('email'));
  });

  describe('the theme', () => {
    it('is on the page at once, before the API has answered', async () => {
      await open();
      await click('theme-dark');
      expect(mode()).toBe('dark');
      const own = { 'ui.theme': 'dark' } as const;
      expect(await saved(SETTINGS, me(own), bootstrapData(own))).toEqual(own);
      expect(mode()).toBe('dark');
      await app.press('Use the default for: Theme');
      expect(mode()).toBeUndefined();
      expect(document.activeElement).toBe(input('theme-system'));
    });

    it('goes back when it could not be saved', async () => {
      await open({ 'ui.theme': 'light' });
      await click('theme-dark');
      await app.fail(SETTINGS, 500);
      expect(mode()).toBe('light');
      expect(input('theme-light').checked).toBe(true);
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
    });

    it('goes back also when the user has left the page', async () => {
      await open({ 'ui.theme': 'light' });
      await click('theme-dark');
      await app.router.navigateByUrl('/nowhere');
      await app.settled();
      expect(mode()).toBe('dark');
      await app.fail(SETTINGS, 500);
      expect(mode()).toBe('light');
    });

    it('does not flash the first one when two are chosen quickly', async () => {
      await open();
      await click('theme-dark');
      await click('theme-light');
      await app.answer(SETTINGS, me({ 'ui.theme': 'dark' }));
      await app.answer(BOOTSTRAP, bootstrapData({ 'ui.theme': 'dark' }));
      expect(mode()).toBe('light');
      await saved(SETTINGS, me({ 'ui.theme': 'light' }), bootstrapData({ 'ui.theme': 'light' }));
      expect(mode()).toBe('light');
    });
  });

  describe('the display name', () => {
    it('shows the initials while it is written, and everywhere when it is saved', async () => {
      await open();
      const preview = () => textOf(app.find('main .av'));
      expect([input('name').value, preview()]).toEqual(['Alice H.', 'AH']);
      await app.fill('#name', 'Zoe Quinn');
      expect(preview()).toBe('ZQ');
      expect(textOf(app.find('header .me .av'))).toBe('AH');
      await app.fill('#name', ' Zoe Quinn ', 'change');
      const data = bootstrapData();
      const answer = me({}, { displayName: 'Zoe Quinn' });
      const body = await saved(NAME, answer, {
        ...data,
        user: { ...data.user, displayName: 'Zoe Quinn' },
      });
      expect(body).toEqual({ displayName: 'Zoe Quinn' });
      expect(textOf(app.find('header .me .av'))).toBe('ZQ');
      expect(textOf(app.find('#menu .who b'))).toBe('Zoe Quinn');
    });

    it('keeps the initials of the name being written when another save is answered', async () => {
      await open();
      await click('email');
      await app.fill('#name', 'Zoe Quinn');
      const own = { 'notifications.emailOnComment': false };
      await saved(SETTINGS, me(own));
      expect(input('name').value).toBe('Zoe Quinn');
      expect(textOf(app.find('main .av'))).toBe('ZQ');
    });

    it.each(['', 'A', '  A ', '😀', 'a'.repeat(41)])('refuses "%s"', async (name) => {
      await open();
      await app.fill('#name', name, 'change');
      expect(errorOf('name')).toBe('Use 2 to 40 characters.');
      await app.expectNoCall();
    });

    it.each(['{{name}}', '{{ title }}', '<b>bold</b>', '😀'.repeat(40)])(
      'shows "%s" as it is',
      async (displayName) => {
        await open({}, { displayName });
        expect(input('name').value).toBe(displayName);
        await app.fill('#name', `${displayName.slice(0, 20)}x`, 'change');
        await app.fill('#name', displayName, 'change');
        expect(errorOf('name')).toBe('');
        await app.answer(NAME, me({}, { displayName: 'x' }));
        const { request } = await app.answer(NAME, me({}, { displayName }));
        expect(request.body).toEqual({ displayName });
      },
    );

    it('stays in the field when the call fails', async () => {
      await open();
      await app.fill('#name', 'Zoe Quinn', 'change');
      await app.fail(NAME, 500);
      expect(input('name').value).toBe('Zoe Quinn');
      expect(errorOf('name')).toBe('Not saved yet. Press Enter to try again.');
    });
  });

  it('the board opens with my new default sort', async () => {
    await open();
    await app.fill('#sort', 'top', 'change');
    const own = { 'list.sort': 'top' } as const;
    await saved(SETTINGS, me(own), bootstrapData(own));
    await app.press('Board', 'header');
    const { request } = await app.answerBoard(requestPage([]));
    expect(request.params.get('sort')).toBe('top');
    expect(app.router.url).toBe('/');
  });
});
