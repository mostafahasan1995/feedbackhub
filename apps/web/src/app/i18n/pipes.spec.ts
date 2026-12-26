import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { provideTestTranslations } from '../../testing/translations';
import ar from './ar.json';
import en from './en.json';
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
  /** The ten names that the migration `core` puts into the lists, with the Arabic of T-30. */
  const BUILT_IN = [
    ['Bug', 'خطأ'],
    ['Feature', 'ميزة'],
    ['Improvement', 'تحسين'],
    ['Question', 'سؤال'],
    ['New', 'جديد'],
    ['Under review', 'قيد المراجعة'],
    ['Planned', 'مخطط له'],
    ['In progress', 'قيد التنفيذ'],
    ['Done', 'مكتمل'],
    ['Declined', 'مرفوض'],
  ];

  function pipeIn(language: 'en' | 'ar') {
    TestBed.configureTestingModule({ providers: [provideTestTranslations(), ListNamePipe] });
    const transloco = TestBed.inject(TranslocoService);
    transloco.setActiveLang(language);
    return { pipe: TestBed.inject(ListNamePipe), transloco };
  }
  /** The texts of both languages are loaded at the start of the app. */
  const loaded = () => TestBed.inject(ApplicationInitStatus).donePromise;

  it.each(BUILT_IN)('says "%s" in Arabic on the Arabic page: %s', async (english, arabic) => {
    const { pipe } = pipeIn('ar');
    await loaded();
    expect(pipe.transform(english)).toBe(arabic);
  });

  it.each(BUILT_IN)('says "%s" in English on the English page', async (english) => {
    const { pipe } = pipeIn('en');
    await loaded();
    expect(pipe.transform(english)).toBe(english);
  });

  it('knows these ten names and no other', () => {
    const english = Object.values(en.names).sort();
    expect(english).toEqual(BUILT_IN.map(([name]) => name).sort());
    expect(Object.values(ar.names).sort()).toEqual(BUILT_IN.map(([, name]) => name).sort());
  });

  // What an admin wrote is never a key and never a placeholder (T-13).
  it.each([
    'Roadmap',
    'planned',
    'PLANNED',
    'Planned ',
    'Planned (old)',
    'In  progress',
    'مخطط له',
    '{{title}}',
    '{{ names.planned }}',
    'constructor',
    '__proto__',
    'toString',
    'names.planned',
    'names',
    'board.title',
    '',
  ])('gives back "%s" unchanged in both languages', async (name) => {
    const { pipe, transloco } = pipeIn('ar');
    await loaded();
    expect(pipe.transform(name)).toBe(name);
    transloco.setActiveLang('en');
    expect(pipe.transform(name)).toBe(name);
  });

  it('follows the language of the page', async () => {
    const { pipe, transloco } = pipeIn('en');
    await loaded();
    expect(pipe.transform('Planned')).toBe('Planned');
    transloco.setActiveLang('ar');
    expect(pipe.transform('Planned')).toBe('مخطط له');
    transloco.setActiveLang('en');
    expect(pipe.transform('Planned')).toBe('Planned');
  });

  it('keeps the name when the texts of the language are not there', async () => {
    const { pipe, transloco } = pipeIn('ar');
    await loaded();
    vi.spyOn(transloco, 'getTranslation').mockReturnValue({} as never);
    expect(pipe.transform('Planned')).toBe('Planned');
  });
});
