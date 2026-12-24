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

  it('without an element, moves it to the h1 inside, also to a new one', async () => {
    @Component({
      selector: 'app-page',
      imports: [KeepFocus],
      template: `<div appKeepFocus>
        @if (loading()) {
          <h1 tabindex="-1">Loading</h1>
        } @else {
          <h1 tabindex="-1">Title</h1>
        }
      </div>`,
    })
    class Page {
      readonly loading = signal(true);
    }
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('h1').focus();
    fixture.componentInstance.loading.set(false);
    await fixture.whenStable();
    expect(document.activeElement?.textContent).toBe('Title');
  });

  it('leaves the focus alone when it is somewhere else', async () => {
    expect((await removeInside('inside', 'outside'))?.id).toBe('outside');
    expect(await removeInside()).toBe(document.body);
  });
});
