# Design

`prototype.html` is the owner's clickable prototype and brand sheet. It is the source for how the web app looks and moves.

It was copied from the owner's claude.ai artifact "FeedbackHub prototype" (version `1798038128-2d7b`) on 23 Dec 2026, from the tool's raw output and not retyped. Do not edit it.

To see it, open the file in a browser. The dark bar at the bottom belongs to the prototype, not to the product: it switches between employee and admin, and between the list states (ready, loading, empty, error). "Identity" in that bar opens the brand sheet: logo, colours, type, motion, components and tokens.

## The rule
A ticket in `docs/plan/tickets.md` decides what is built. The prototype decides how it looks and moves.
- In a ticket and in the prototype: build it as the prototype shows it.
- Only in a ticket: build it from the same tokens and components.
- Only in the prototype: if it needs data, an API route or a setting that no ticket names, do not build it. If it is only how a built screen looks, keep it.
- The contracts win over the prototype's sample data, limits and names, for example the sort names and the page size.

## What to copy
- Tokens: the first block of the `<style>` element, from `:root{` to its closing brace. Its comment says "Tokens: copy this block into the Angular app". Copy it unchanged. A component never holds a raw colour, font, radius, easing or duration: it uses a token.
- Component styles: the rest of the `<style>` element. Keep the class names (`.btn`, `.in`, `.sw`, `.vote`, `.item`, `.state`, `.toast` and the others), so the prototype stays a usable reference.
- Markup: follow the prototype's structure, ARIA attributes and visible texts. Texts go through translation keys.
- Icons: the paths in the object `P` of the prototype's script, drawn with the class `.ic`. No icon library.
- The brand shape: the path `SHAPE`, a speech bubble that points up. It is the logo, the vote button and the chart on the board.

Do not copy the script. It builds HTML from strings and keeps its data in the browser. The app uses Angular templates and the API.

## Theme
- Colours use `light-dark()`: one token holds a light and a dark value, and `color-scheme` on `<html>` chooses.
- No attribute means "follow the device". `data-mode="light"` or `data-mode="dark"` on `<html>` is the user's choice.
- The `data-theme` rules serve the page that hosts the prototype. The app needs only `data-mode`.

## Fonts
Gabarito for headings and numbers, Figtree for text. The prototype loads them from Google Fonts. The app does not: it serves them itself from the packages `@fontsource-variable/gabarito` and `@fontsource-variable/figtree`, so no request leaves our origin.

## Motion
Tokens: `--spring`, `--glide`, `--fast` (160 ms), `--base` (260 ms), `--slow` (520 ms).
- Vote: the shape hops and the number rolls. See the function `cheer`, without its small flying bubbles.
- Reorder: rows slide to their new place in 420 ms. See the function `flip`.
- Open: dialogs and messages rise in, menus drop in. See the keyframes `rise` and `drop`.
- Page change: the content rises in. See the keyframes `enter`.
- Loading: a slow shimmer in the real layout. See the keyframes `shine`.

Rules:
- Plain CSS and the Web Animations API, as in the prototype. No animation package.
- All motion is off under `prefers-reduced-motion: reduce`. It is the last rule of the stylesheet: keep it.
- Browser tests run with reduced motion.

## Accessibility that must survive the copy
- A skip link, a visible focus ring on every control, and controls at least 44 px tall.
- Status is never shown by colour alone: the circle (`.pip`) fills with the status's progress, and a closed status is crossed out.
- `aria-pressed` on vote and filter buttons, `aria-current` on navigation and page numbers, live regions for results and messages.
- An error is linked to its field with `aria-describedby`, and the field gets `aria-invalid`.
- After navigation, focus moves to the page heading.

## Screens and their tickets
- Header and account menu: T-05.
- Loading, empty and error states, and messages: T-06.
- Board (filters, search, sort, rows, pager, chart): T-11. Vote button: T-13.
- "New request" dialog: T-12. Its box "Someone may have asked already": T-20.
- Request page: T-12. Comments: T-14. The admin box "Triage": T-15.
- Admin, "Rules and features": T-17. Admin, "Categories and statuses": T-19.
- Preferences: T-18. "Delete account": T-21.
- "Comments waiting for approval": T-22.
- Sign in: T-29, as a Keycloak theme. Keycloak owns that page. The app never draws a password field.
- Identity: reference only.

## Designed, not built
The prototype shows these, and no ticket builds them. SCOPE.md lists them.
- The Roadmap page and its switch.
- The sorts "Most discussed" and "Recently updated", the "My votes" filter, and the counts beside the filters.
- The list of new requests on the Triage page. The board sorted by newest does this.
- Undo after a delete or a status change. A delete asks for confirmation instead.
- Drafts kept in the browser, and the button "Keep as draft".
- "Upvote" inside the box of similar requests, and the "Similar requests" box on the request page.
- The email switches "Status changes" and "Weekly summary".
- German and French.
- The Google button. GitHub is the one social provider.
- The avatar colour picker. The avatar colour comes from the user id.
- An admin changing a request's category.
- The animated left half of the sign-in page.
- The keyboard shortcut `n` for a new request.

## Right-to-left (T-24)
Most of the stylesheet uses logical properties. These places use left and right, and need a fix: the icon and the `/` hint in `.find`, the arrow of `select.in`, the knob of `.sw`, `.skip`, `.menu`, `#toasts`, `.rail h2`, the marker of `.track li.now`, and the back arrow icon.
