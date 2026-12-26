# FeedbackHub enhancements: answers and proposal

A proposal of 26 Dec 2026, written after the owner tried the app by hand and asked five questions. It is not the plan: the plan is [tickets.md](tickets.md). An item becomes a ticket there when the owner approves it. Nothing here is built.

Four days are left, and the brief grades reasoning and honesty above features.

## What the brief asks (read again in full)
- Notifications: only "email notification preferences (e.g. on comments to my requests)". That is built.
- It says nothing about caching, live updates or a dashboard.
- UX is graded on loading, empty and error states, the keyboard, a responsive layout and validation messages. "The quality and consistency of what you deliver" is graded too.
- SCOPE.md must say "what you would do next with another week". Some of the points below belong there.

## 1. The id in the address
- **Answer:** it is right, and it is common practice. The id is a name, not a secret.
- **Any user can change it, and the server decides.** Text that is not an id, or an unknown id: 404 (`apps/api/src/common/id-param.ts`). Reading a request: every signed-in person may. Changing or deleting someone else's: 403. One test has a row for every route (`apps/api/test/role-matrix.e2e-spec.ts`).
- **Why a random id and not 1, 2, 3:** nobody can count the requests or walk through them. **Why not the title:** a title changes, can be Arabic, and is not unique.
- **Proposal:** no code. One new entry in DECISIONS.md, because the documents do not explain this yet. Size S.

## 2. Caching
- **Answer:** there is caching where it is safe, and none where it would be wrong.
- **There:** script, style and font files for a year (`apps/web/nginx.conf`); unchanged answers of the API as "304 Not Modified"; Keycloak's signing keys in the API; the start data in the page.
- **Not there, on purpose:** settings and lists in the API's memory. With two copies of the API, one would go on with old rules after an admin's change (DECISIONS.md, "Configuration").
- **Measured** on the owner's PC on 26 Dec 2026, from the API's own log, with the demo data: 1,531 calls, half of them under 6 ms and 95% under 29 ms. The list (`GET /api/requests`, 616 calls): half under 7 ms. 323 answers were "304 Not Modified". Nothing was measured with more than the demo data.
- **Proposal:** no cache. Add the numbers to DECISIONS.md. A cache comes when a measurement with data of a real size asks for it. Size S.

## 3. Notifications
- **Answer:** not necessary for the brief. The email for a new comment, with the user's switch, is built.
- **Real gaps:** nobody is told when a status changes, or when an admin approves or deletes a comment.
- **Live push (Server-Sent Events)** is the right tool later, but it is large: a sign-in for the stream, a message between the copies of the API, reconnecting, tests. Not safe in four days.
- **Proposal:** no code now. SCOPE.md says what is missing and how it would be built: first an email "status changed" through the outbox, then a list in the app fed by Server-Sent Events. Size S.

## 4. Arabic names in the database (a new ticket, T-31)
- **The owner's point:** the fixed list of T-30 leaves two logics. The names are translated on every page but the admin page, and a name that an admin adds has one language. This replaces it with one logic.
- **Build:** a second, optional name for each category and status. A migration fills the ten built-in rows. The admin page gets a field "Arabic name" for add and edit. The Arabic page shows it, or the English name when it is empty. The fixed list in the web app goes away.
- **Rules:** 1 to 24 characters, unique in its list. The English name stays required.
- **Cost:** a migration, the API, the admin page; about 20 source files and 20 test files. Size L, level A.
- **For AI_COLLABORATION.md:** T-30 worked and is replaced by something better. That is a true example for "6.5 A rejection".

## 5. The look (a new ticket, T-32, and two decisions)
What 147 screenshots of 26 Dec show, the app beside the prototype. They were taken on the owner's PC and are not in the repo.
- **Why the board has no shape:** the prototype's chart has columns of different height. Ours are five equal "3", because the demo data has three users. The prototype also shows a count beside each filter; the app has none.
- **The vote button:** its outline has a contrast of 1.3 to 1 in the light theme and 1.6 to 1 in the dark one. The rule for a control is 3 to 1. The owner did not recognise it as a button.
- **The Triage page** is almost empty while approval is off.
- **Small faults:** no hover on tabs and choices; "Recent" and "Board" open the same page with the present defaults, and "Recent" is never marked as the current page; on the admin page the category rows are shorter than the status rows; at 360 px a cut row of tabs gives no sign that it scrolls, and the account menu covers the links.
- **Good:** axe found nothing on 83 pictures, and nothing scrolls sideways at 360 px.

T-32 "Finishing pass", a fixed list, size M, level B:
1. Vote button: a stronger outline in a colour the design already has, and a tooltip.
2. Hover for tabs, choices, pinned rows and chart columns.
3. Triage page: an intro line and an empty state.
4. The small faults above.
5. Demo data: more demo colleagues who vote, so the chart has a shape. They are in the database only; three people can still sign in.

Two decisions for the owner, because the design rule says "only the prototype's motion":
- **Rows rise in when a page opens.** It reuses a motion of the prototype. Proposed: yes.
- **A fade when the theme changes.** New design. Proposed: only if time is left.

Not before the deadline: another font, a footer, an animation package, the counts beside the filters and the Roadmap page (both need API work and stay under "Designed, not built").

The sign-in page in our design is T-29, which was cut first. It is the first screen a reviewer sees. Proposed: build it last, if time is left.

## Order (proposed)
1. 26 to 27 Dec: the three text items (ids, caching numbers, notifications) go into the final documents.
2. 27 Dec: T-31. The owner, by hand: GitHub sign-in with real keys, protect `main`.
3. 28 Dec: T-32, then the README screenshots, then `v0.3.0`.
4. Cut rule: what is not merged on 28 Dec evening goes into SCOPE.md as a next step.
5. 29 and 30 Dec stay as planned: code tour, mock interview, submit.

## The owner's decisions
1. T-31: build it? Proposed: yes, with the cut rule.
2. T-32: the list as it is, and which of the two motion items?
3. T-29: build it last, if time is left?
4. Who runs them: the session on the server (proposed, because level A needs its full loop), or the owner's PC.
