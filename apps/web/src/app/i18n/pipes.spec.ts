import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { provideTestTranslations } from '../../testing/translations';
import { ago, inTime, ListNamePipe, PluralPipe } from './pipes';

describe('ago', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const minute = 60_000;
  const day = 24 * 60 * minute;

  it.each([
    [-5000, 'now'],
    [59_000, 'now'],
    [minute, '1 minute ago'],
    [59 * minute, '59 minutes ago'],
    [60 * minute, '1 hour ago'],
    [day - 1, '23 hours ago'],
    [day, '1 day ago'],
    [13 * day, '13 days ago'],
    [14 * day, '2 weeks ago'],
    [59 * day, '8 weeks ago'],
    [60 * day, '2 months ago'],
  ])('%i ms: %s', (age, text) => {
    expect(ago(new Date(now - age).toISOString(), now, 'en')).toBe(text);
  });

  it('speaks the language of the app', () => {
    expect(ago(new Date(now - 3 * day).toISOString(), now, 'ar')).toBe('قبل 3 أيام');
  });
});

describe('inTime', () => {
  it.each([
    [20, 'in 1 minute'],
    [3599, 'in 60 minutes'],
    [3600, 'in 1 hour'],
    [4 * 3600 - 5, 'in 4 hours'],
  ])('%i s: %s', (seconds, text) => {
    expect(inTime(seconds, 'en')).toBe(text);
  });
});

describe('PluralPipe', () => {
  it('takes the form for the number', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations(), PluralPipe] });
    await TestBed.inject(PluralPipe);
    const pipe = TestBed.inject(PluralPipe);
    expect(pipe.transform('board.found', 1)).toBe('1 request found');
    expect(pipe.transform('board.found', 0)).toBe('0 requests found');
    expect(pipe.transform('board.found', 22)).toBe('22 requests found');
  });

  it.each([
    [0, 'لا أصوات'],
    [1, 'صوت واحد'],
    [2, 'صوتان'],
    [3, '3 أصوات'],
    [11, '11 صوتًا'],
    [100, '100 صوت'],
    [103, '103 أصوات'],
  ])('knows the six forms of Arabic: %i', async (count, text) => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations(), PluralPipe] });
    const pipe = TestBed.inject(PluralPipe);
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('ar'));
    transloco.setActiveLang('ar');
    expect(pipe.transform('form.votes', count)).toBe(text);
  });
});

describe('ListNamePipe', () => {
  function pipeIn(language: 'en' | 'ar') {
    TestBed.configureTestingModule({ providers: [provideTestTranslations(), ListNamePipe] });
    const transloco = TestBed.inject(TranslocoService);
    transloco.setActiveLang(language);
    return { pipe: TestBed.inject(ListNamePipe), transloco };
  }
  /** The texts of both languages are loaded at the start of the app. */
  const loaded = () => TestBed.inject(ApplicationInitStatus).donePromise;
  const praise = { name: 'Praise', nameAr: 'مديح' };

  it('gives the Arabic name on the Arabic page, and the English one on the English page', async () => {
    const { pipe, transloco } = pipeIn('en');
    await loaded();
    expect(pipe.transform(praise)).toBe('Praise');
    transloco.setActiveLang('ar');
    expect(pipe.transform(praise)).toBe('مديح');
    transloco.setActiveLang('en');
    expect(pipe.transform(praise)).toBe('Praise');
  });

  // Also a built-in name: there is no list of words in the web app any more.
  it.each(['Praise', 'Bug', 'Planned'])(
    'gives "%s" on both pages without an Arabic name',
    async (name) => {
      const { pipe, transloco } = pipeIn('ar');
      await loaded();
      expect(pipe.transform({ name, nameAr: null })).toBe(name);
      transloco.setActiveLang('en');
      expect(pipe.transform({ name, nameAr: null })).toBe(name);
    },
  );

  // What an admin wrote is never a key and never a placeholder (T-13).
  it.each(['{{title}}', '{{ name }}', 'constructor', '__proto__', 'names.planned', 'board.title'])(
    'gives "%s" as it is, as either name',
    async (text) => {
      const { pipe, transloco } = pipeIn('ar');
      await loaded();
      expect(pipe.transform({ name: 'x', nameAr: text })).toBe(text);
      expect(pipe.transform({ name: text, nameAr: null })).toBe(text);
      transloco.setActiveLang('en');
      expect(pipe.transform({ name: text, nameAr: 'x' })).toBe(text);
    },
  );
});
