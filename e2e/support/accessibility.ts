import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** No axe finding on the page as it is now, in the light and in the dark theme. */
export async function expectAccessible(page: Page): Promise<void> {
  await inBothThemes(page, async (theme) => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    const found = violations.map(({ id, help, nodes }) => ({
      id,
      help,
      where: nodes.map(({ target }) => target.join(' ')),
    }));
    expect(found, `axe, ${theme} theme`).toEqual([]);
  });
}

/** The focus ring of the focused element stands out from what is behind it (WCAG asks for 3:1). */
export async function expectVisibleFocusRing(page: Page): Promise<void> {
  await inBothThemes(page, async (theme) => {
    expect(await focusRingContrast(page), `focus ring, ${theme} theme`).toBeGreaterThanOrEqual(3);
  });
}

/** Presses Tab until the element with this name has the focus, as a keyboard user would. */
export async function tabTo(page: Page, name: string): Promise<void> {
  const target = page.locator(':focus').and(page.getByRole('button', { name, exact: true }));
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press('Tab');
    if ((await target.count()) > 0) return;
  }
  throw new Error(`Tab does not reach "${name}".`);
}

async function inBothThemes(page: Page, look: (theme: string) => Promise<void>): Promise<void> {
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    await look(colorScheme);
  }
}

function focusRingContrast(page: Page): Promise<number> {
  return page.evaluate(() => {
    const element = document.activeElement!;
    const ring = getComputedStyle(element);
    if (ring.outlineStyle === 'none' || parseFloat(ring.outlineWidth) < 1) return 0;
    for (let shown: Element | null = element; shown; shown = shown.parentElement) {
      if (getComputedStyle(shown).opacity !== '1')
        throw new Error('Cannot judge a ring that is see-through.');
    }
    let behind = element.parentElement!;
    while (getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') {
      behind = behind.parentElement!;
    }
    const luminance = (colour: string) => {
      // "rgba(…)" is see-through, and other forms have other numbers. An error is better than a wrong answer.
      const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
      if (!parts) throw new Error(`Cannot judge the colour ${colour}.`);
      const [r, g, b] = parts.slice(1).map((part) => {
        const value = Number(part) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [light, dark] = [ring.outlineColor, getComputedStyle(behind).backgroundColor]
      .map(luminance)
      .sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  });
}
