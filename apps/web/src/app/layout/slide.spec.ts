import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { reducedMotion } from '../../testing/browser';
import { Slide } from './slide';

@Component({
  selector: 'app-rows',
  imports: [Slide],
  template: `<div [appSlide]="rows()">
    @for (row of rows(); track row) {
      <p [attr.data-k]="row">{{ row }}</p>
    }
  </div>`,
})
class Rows {
  readonly rows = signal(['a', 'b', 'c']);
}

describe('Slide', () => {
  /** jsdom has no layout: a row is 100 px tall and stands where its index says. */
  function place(this: HTMLElement): DOMRect {
    const top = [...(this.parentElement?.children ?? [])].indexOf(this) * 100;
    return { left: 0, top, height: 100 } as DOMRect;
  }

  async function reorder(rows: string[]) {
    const moved: string[] = [];
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(place);
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, frames) {
      const [from] = frames as Keyframe[];
      moved.push(`${this.textContent}: ${from['transform']}`);
      return {} as Animation;
    });
    const fixture = TestBed.createComponent(Rows);
    await fixture.whenStable();
    expect(moved).toEqual([]);
    fixture.componentInstance.rows.set(rows);
    await fixture.whenStable();
    return moved;
  }

  afterEach(() => {
    vi.restoreAllMocks();
    reducedMotion.on = true;
  });

  it('starts each row at its old place and lets a new one rise in', async () => {
    reducedMotion.on = false;
    expect(await reorder(['c', 'b', 'new', 'a'])).toEqual([
      'c: translate(0px,200px)',
      'new: translateY(14px)',
      'a: translate(0px,-300px)',
    ]);
  });

  it('does not move anything when the device asks for less motion', async () => {
    expect(await reorder(['c', 'b', 'a'])).toEqual([]);
  });
});
