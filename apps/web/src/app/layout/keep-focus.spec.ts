import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { KeepFocus } from './keep-focus';

@Component({
  selector: 'app-sample',
  imports: [KeepFocus],
  template: `<h2 tabindex="-1" #heading>List</h2>
    <button id="outside">x</button>
    <div [appKeepFocus]="heading">
      @if (shown()) {
        <button id="inside">x</button>
      }
    </div>`,
})
class Sample {
  readonly shown = signal(true);
}

describe('KeepFocus', () => {
  async function removeInside(...focus: string[]) {
    const fixture = TestBed.createComponent(Sample);
    const page: HTMLElement = fixture.nativeElement;
    document.body.append(page);
    await fixture.whenStable();
    for (const id of focus) page.querySelector<HTMLElement>(`#${id}`)?.focus();
    fixture.componentInstance.shown.set(false);
    await fixture.whenStable();
    return document.activeElement;
  }

  it('moves the focus to the given element when the focused one goes away', async () => {
    expect((await removeInside('inside'))?.textContent).toBe('List');
  });

  it('leaves the focus alone when it is somewhere else', async () => {
    expect((await removeInside('inside', 'outside'))?.id).toBe('outside');
    expect(await removeInside()).toBe(document.body);
  });
});
