import { TestBed } from '@angular/core/testing';
import { Marked } from './marked';

async function render(text: string, search: string) {
  const fixture = TestBed.createComponent(Marked);
  fixture.componentRef.setInput('text', text);
  fixture.componentRef.setInput('search', search);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement;
  return {
    text: host.textContent,
    marks: [...host.querySelectorAll('mark')].map((m) => m.textContent),
  };
}

describe('Marked', () => {
  it.each([
    ['Export to PDF', 'pdf', ['PDF']],
    ['Report on the report page', ' report ', ['Report', 'report']],
    ['100% of (a+b)', '(a+b)', ['(a+b)']],
    ['Nothing here', 'x', []],
    ['Nothing here', '  ', []],
    // The lower case of this letter is longer, so a position in the lower-case text would be wrong.
    ['İstanbul office', 'office', ['office']],
    ['<img src=x onerror=alert(1)>', 'img', ['img']],
  ])('in "%s" for "%s"', async (text, search, marks) => {
    expect(await render(text, search)).toEqual({ text, marks });
  });
});
