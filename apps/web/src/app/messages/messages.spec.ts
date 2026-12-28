import { TestBed } from '@angular/core/testing';
import { provideTestTranslations } from '../../testing/translations';
import { Messages } from './messages';
import { Toasts } from './toasts';

describe('Messages', () => {
  let messages: Messages;
  const texts = () => messages.list().map((message) => message.text);

  beforeEach(() => {
    vi.useFakeTimers();
    messages = TestBed.inject(Messages);
  });
  afterEach(() => vi.useRealTimers());

  it('removes a message after 4.2 seconds', () => {
    messages.show('a');
    vi.advanceTimersByTime(4199);
    expect(texts()).toEqual(['a']);
    vi.advanceTimersByTime(1);
    expect(texts()).toEqual([]);
  });

  it('shows the same text once, and starts its time again', () => {
    messages.show('a');
    vi.advanceTimersByTime(3000);
    messages.show('b');
    messages.show('a');
    expect(texts()).toEqual(['b', 'a']);
    vi.advanceTimersByTime(4000);
    expect(texts()).toEqual(['b', 'a']);
  });

  it('keeps the last three', () => {
    for (const text of ['a', 'b', 'c', 'd']) messages.show(text);
    expect(texts()).toEqual(['b', 'c', 'd']);
  });

  it('keeps the one about the ended session until the user closes it', () => {
    messages.show('errors.signedOut');
    for (const text of ['a', 'b', 'c']) messages.show(text);
    expect(texts()).toEqual(['errors.signedOut', 'b', 'c']);
    vi.advanceTimersByTime(60_000);
    expect(texts()).toEqual(['errors.signedOut']);
    messages.close(messages.list()[0].id);
    expect(texts()).toEqual([]);
  });
});

describe('Toasts', () => {
  it('has a polite live region before the first message, and a close button', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    const fixture = TestBed.createComponent(Toasts);
    await fixture.whenStable();
    const region = (fixture.nativeElement as HTMLElement).querySelector('#toasts');
    expect(region?.getAttribute('role')).toBe('status');
    expect(region?.getAttribute('aria-live')).toBe('polite');

    TestBed.inject(Messages).show('errors.server');
    await fixture.whenStable();
    expect(region?.textContent).toContain('Something went wrong on our side');
    region?.querySelector('button')?.click();
    await fixture.whenStable();
    expect(region?.querySelector('.toast')).toBeNull();
  });
});
