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

/** Opens, takes the focus and gives it back. The focus trap of a real dialog is not there. */
const openedFrom = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function () {
  if (this.open) throw new Error('The dialog is open already.');
  openedFrom.set(this, document.activeElement);
  this.open = true;
  this.querySelector<HTMLElement>('button, input')?.focus();
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  (openedFrom.get(this) as HTMLElement | null)?.focus();
  setTimeout(() => this.dispatchEvent(new Event('close')));
};
