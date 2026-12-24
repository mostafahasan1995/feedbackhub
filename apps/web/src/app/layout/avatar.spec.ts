import { TestBed } from '@angular/core/testing';
import { Avatar, avatarColour, initials } from './avatar';

describe('initials', () => {
  it.each([
    ['Alice Haddad', 'AH'],
    ['  bob   van miller ', 'BV'],
    ['Zoë', 'Z'],
    ['', '?'],
  ])('of "%s" are %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe('avatarColour', () => {
  it('is one of six and is the same each time', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `00000000-0000-4000-8000-${i}`);
    const colours = ids.map(avatarColour);
    expect(ids.map(avatarColour)).toEqual(colours);
    expect(new Set(colours)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });
});

describe('Avatar', () => {
  it('keeps its colour when the name changes', () => {
    const fixture = TestBed.createComponent(Avatar);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('userId', 'some-id');
    fixture.componentRef.setInput('name', 'Alice Haddad');
    fixture.detectChanges();
    const colour = host.style.getPropertyValue('--av');
    expect(host.textContent).toBe('AH');
    expect(colour).toMatch(/^var\(--av-[1-6]\)$/);

    fixture.componentRef.setInput('name', 'Bob Miller');
    fixture.detectChanges();
    expect(host.textContent).toBe('BM');
    expect(host.style.getPropertyValue('--av')).toBe(colour);
  });
});
