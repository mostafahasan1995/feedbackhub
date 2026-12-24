import { Component, computed, input } from '@angular/core';

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  // Spread, not [0]: a letter outside the basic plane is two code units.
  return (
    words
      .map((word) => [...word][0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  );
}

/** Which of the six colours `--av-1` to `--av-6` a user gets. */
export function avatarColour(userId: string): number {
  const sum = [...userId].reduce((total, char) => total + char.charCodeAt(0), 0);
  return (sum % 6) + 1;
}

@Component({
  selector: 'app-avatar',
  template: `{{ text() }}`,
  host: { class: 'av', 'aria-hidden': 'true', '[style.--av]': 'colour()' },
})
export class Avatar {
  readonly userId = input.required<string>();
  readonly name = input.required<string>();
  protected readonly text = computed(() => initials(this.name()));
  protected readonly colour = computed(() => `var(--av-${avatarColour(this.userId())})`);
}
