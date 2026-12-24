import { Component, computed, input } from '@angular/core';

interface Part {
  text: string;
  hit: boolean;
}

/** Cuts a text at every place where the search was found. Upper and lower case do not matter. */
export function markParts(text: string, search: string): Part[] {
  const wanted = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!wanted) return [{ text, hit: false }];
  // With a group in the pattern, split keeps what it cut out: every second part is a hit.
  return text
    .split(new RegExp(`(${wanted})`, 'giu'))
    .map((part, index) => ({ text: part, hit: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}

@Component({
  selector: 'app-marked',
  template: `@for (part of parts(); track $index) {
    @if (part.hit) {
      <mark>{{ part.text }}</mark>
    } @else {
      <ng-container>{{ part.text }}</ng-container>
    }
  }`,
})
export class Marked {
  readonly text = input.required<string>();
  readonly search = input('');
  protected readonly parts = computed(() => markParts(this.text(), this.search()));
}
