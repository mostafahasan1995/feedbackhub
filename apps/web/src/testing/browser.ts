/**
 * Parts of a browser that jsdom does not have. The build runs this file before every test file.
 * What they look like on the screen is checked in a real browser.
 */

/** The tests run with reduced motion, as the browser tests do. A test may switch it off. */
export const reducedMotion = { on: true };

window.matchMedia = (query) =>
  ({
    matches: query.includes('prefers-reduced-motion') && reducedMotion.on,
  }) as MediaQueryList;

Element.prototype.animate ??= () => ({}) as Animation;
Element.prototype.scrollIntoView ??= () => undefined;
HTMLElement.prototype.hidePopover ??= () => undefined;
