# FeedbackHub — Work Breakdown & Backlog

**Role:** Senior Full Stack Developer — Technical Assignment (digitalfuture)
**Product:** FeedbackHub — internal product feedback board
**Purpose of this document:** Decompose the assignment into clear, standard, independently testable units of work *before* any planning or coding. Each story is written so it can be estimated, built, and verified on its own.

---

## 0. How to read this document

Every story uses the same shape:

- **ID** — stable reference (e.g. `US-B3`).
- **Description (شرح)** — what the piece is, in plain language.
- **User story** — `As a <role>, I want <capability>, so that <value>`.
- **Acceptance Criteria (AC)** — written as `Given / When / Then`. All must pass for the story to be "done".
- **Test cases** — concrete checks (happy path + negative). These map to automated tests.
- **Edge cases** — the tricky states we must handle deliberately, not by accident.

**Roles:** `Guest` (unauthenticated), `User` (authenticated employee), `Admin` (product team).
**Priority (MoSCoW):** `M` Must, `S` Should, `C` Could.
**Definition of Done (applies to every story):** code + tests green, authorization enforced **on the server**, loading/empty/error states handled in UI, input validated both client and server, no secrets in code, commit history honest (AI-heavy commits marked).

---

## Epic A — Identity & Access

> Open-source identity provider (Keycloak). Email/password + at least one social provider. We never implement auth primitives ourselves. Roles resolved from the token on the server.

### US-A1 — Sign up / sign in (M)
- **Description (شرح):** Users authenticate through the identity provider (Keycloak), not a hand-rolled login. Email/password and at least one social provider (Google) are supported.
- **User story:** As a Guest, I want to register or sign in through a trusted identity provider, so that I can access the board without the app storing my password.
- **Acceptance Criteria:**
  - Given a Guest on a protected page, When they are unauthenticated, Then they are redirected to the IdP login.
  - Given valid email/password at the IdP, When login succeeds, Then the app receives a token and shows the user as signed in.
  - Given the Google provider, When the user chooses it and consents, Then they land back signed in with a user record provisioned on first login.
  - Given a signed-in user, When the access token expires, Then it is silently refreshed without losing the current page.
- **Test cases:**
  - Email/password happy path → authenticated session.
  - Google social login happy path → authenticated session + user auto-provisioned.
  - Wrong password → IdP rejects, app stays unauthenticated.
  - Expired access token → silent refresh, request retried once.
- **Edge cases:** first-ever login provisions the local user profile exactly once; same email via password *and* Google (account linking policy — documented); refresh-token expiry → clean redirect to login, no infinite loop; clock skew on token validation.

### US-A2 — Roles & server-side authorization (M)
- **Description (شرح):** `User` vs `Admin` is derived from the verified token/claims on the backend. The UI may hide admin controls, but every admin action is independently enforced server-side.
- **User story:** As the system owner, I want authorization enforced on the server, so that hiding a button in the UI is never what protects an action.
- **Acceptance Criteria:**
  - Given a User calling an admin-only endpoint directly, When the request is made, Then the server returns `403` regardless of the UI.
  - Given an Admin, When they call the same endpoint, Then it succeeds.
  - Given any request, When the token is missing/invalid/expired, Then the server returns `401`.
- **Test cases:** User → admin endpoint = 403; Admin → admin endpoint = 200; no token = 401; tampered token = 401; valid token, wrong audience/issuer = 401.
- **Edge cases:** role changes mid-session (token still says User until refresh — documented); admin demoted while acting; forged `role` claim rejected because signature/issuer are verified.

### US-A3 — Session & logout (S)
- **Description (شرح):** Users can sign out; session state is predictable across tabs.
- **User story:** As a User, I want to log out, so that my session ends on a shared machine.
- **Acceptance Criteria:** Given a signed-in user, When they log out, Then tokens are cleared and protected pages redirect to login; When logged out in one tab, Then other tabs reflect it on next navigation.
- **Test cases:** logout clears tokens; protected route after logout → login; back button after logout does not expose protected data.
- **Edge cases:** logout with an in-flight request; multi-tab logout.

---

## Epic B — Feedback Requests

### US-B1 — Submit a request (M)
- **Description (شرح):** A User creates a feedback request with title, description, and category.
- **User story:** As a User, I want to submit a feedback request, so that my idea is captured once and made visible.
- **Acceptance Criteria:**
  - Given a signed-in User with valid title/description/category, When they submit, Then the request is created with status = default ("New"), author = them, vote/comment counts = 0, and appears in the list.
  - Given an invalid form (empty title, title too long, unknown category), When they submit, Then the server rejects with field-level messages and nothing is created.
- **Test cases:** valid create → 201 + visible in list; empty title → 400 + message; title over max length → 400; non-existent/retired category → 400; unauthenticated create → 401.
- **Edge cases:** title at exact max boundary; description very long (store/stream limits); HTML/script in fields (stored safely, rendered escaped); duplicate-looking title allowed but flagged client-side (non-blocking).

### US-B2 — Browse request list: sort, filter, search, paginate (M)
- **Description (شرح):** The landing list is sorted, filterable by status and category, text-searchable, and paginated. Pinned items surface at the top.
- **User story:** As a User, I want to sort, filter, search, and page through requests, so that I can find what matters without scrolling endlessly.
- **Acceptance Criteria:**
  - Given requests exist, When I open the list, Then I see a paginated set with vote count, comment count, status, category, author, and timestamps.
  - Given a status and/or category filter, When applied, Then only matching requests show, and pagination reflects the filtered total.
  - Given a search term, When entered, Then results match title/description (case-insensitive) and update the count.
  - Given sort = top/new, When chosen, Then order changes accordingly, with pinned items held at the top.
- **Test cases:** default list paginated; filter by status; filter by category; combined filter+search; sort by votes vs newest; pinned appears first; page 2 returns next slice; empty result → empty state.
- **Edge cases:** filter combination yielding zero results; page number beyond last page; search with special characters / SQL-ish input (parameterized, safe); very large dataset performance (indexes); pinned + sort interaction is deterministic and documented.

### US-B3 — View request detail + discussion (M)
- **Description (شرح):** Opening a request shows full detail, its vote state for the current user, and the comment thread.
- **User story:** As a User, I want to open a request and read its discussion, so that I understand the idea before voting or commenting.
- **Acceptance Criteria:** Given a valid request id, When opened, Then detail + comments (paginated) + my current vote state render; Given an invalid/deleted id, Then a clear not-found state shows.
- **Test cases:** open existing → full detail; open missing → 404 UI; my vote state reflected; comment thread paginated.
- **Edge cases:** request deleted while open; comment added by another user concurrently; deep-link to a filtered-out request still opens.

### US-B4 — Edit own request (M)
- **Description (شرح):** Authors can edit their own request's editable fields (e.g. description); admins can edit any.
- **User story:** As a User, I want to edit my own request, so that I can refine it after posting.
- **Acceptance Criteria:** Given the author, When they edit valid fields, Then changes save and `updatedAt` advances; Given a non-author non-admin, When they attempt edit, Then server returns 403.
- **Test cases:** author edit → 200; non-author edit → 403; admin edit any → 200; invalid payload → 400.
- **Edge cases:** concurrent edit (last-write-wins vs optimistic concurrency — documented); editing status is admin-only even for the author.

### US-B5 — Delete own request (M)
- **Description (شرح):** Authors delete their own request; admins delete any. Votes/comments handled consistently (cascade or soft-delete — documented).
- **User story:** As a User, I want to delete my own request, so that I can remove something I no longer stand behind.
- **Acceptance Criteria:** Given the author, When they delete, Then it is removed from the list and its votes/comments handled per policy; Given a non-author non-admin, Then 403.
- **Test cases:** author delete → gone; non-author → 403; admin delete any → gone; delete cascades/soft-deletes per policy.
- **Edge cases:** delete while others are commenting/voting; idempotent re-delete; restore not in scope (documented in SCOPE.md).

---

## Epic C — Voting

### US-C1 — Upvote and withdraw vote (M)
- **Description (شرح):** A User may upvote a request at most once and may withdraw the vote. Vote count is derived from individual votes.
- **User story:** As a User, I want to upvote requests I care about and take it back, so that the board reflects real demand.
- **Acceptance Criteria:**
  - Given a User who hasn't voted, When they upvote, Then a vote is recorded and the count increments by exactly one.
  - Given a User who has voted, When they vote again, Then no second vote is created (idempotent) and the count is unchanged.
  - Given a User who has voted, When they withdraw, Then the vote is removed and the count decrements by one.
- **Test cases:** first vote → +1; double vote → still +1; withdraw → -1; withdraw when not voted → no-op; unauthenticated vote → 401.
- **Edge cases:** concurrent double-click (unique constraint prevents 2 votes); voting on a just-deleted request → clean error; count never goes negative; self-vote on own request (allowed/decision documented).

---

## Epic D — Comments

### US-D1 — Add comment (M)
- **Description (شرح):** Users comment on a request. Comment count is derived.
- **User story:** As a User, I want to comment on a request, so that I can add context or support.
- **Acceptance Criteria:** Given valid text, When posted, Then the comment appears with author + timestamps and the count increments; Given empty/over-long text, Then 400 with message.
- **Test cases:** valid comment → 201; empty → 400; over max length → 400; unauthenticated → 401; count increments.
- **Edge cases:** comment-requires-approval setting ON → comment is pending, not counted until approved; script/HTML escaped on render; comment on deleted request → error.

### US-D2 — Edit / delete own comment (M)
- **Description (شرح):** Authors edit and delete their own comments; admins can delete any (moderation).
- **User story:** As a User, I want to edit or delete my own comment, so that I can correct or retract it.
- **Acceptance Criteria:** Given the comment author, When they edit/delete, Then it succeeds and count/updatedAt reflect it; Given a non-author non-admin, Then 403; Given an admin, Then delete-any succeeds.
- **Test cases:** author edit → 200; author delete → count -1; non-author edit → 403; admin delete any → 200.
- **Edge cases:** edit after approval (re-approval policy documented); delete a pending comment; concurrent edit/delete.

---

## Epic E — Taxonomy (Categories & Statuses)

### US-E1 — Admin manages categories (M)
- **Description (شرح):** Admins add categories and retire unused ones. Categories are the set users pick from.
- **User story:** As an Admin, I want to curate categories, so that submissions stay organized.
- **Acceptance Criteria:** Given an Admin, When they add a category, Then it becomes selectable; When they retire a category in use, Then it is hidden for new requests but existing requests keep their reference (no orphan/break).
- **Test cases:** add category → appears in picker; retire category → not offered on new requests; existing requests with retired category still render; non-admin manage → 403; duplicate name → 400.
- **Edge cases:** retiring a category attached to many requests; renaming vs retiring; deleting vs soft-retiring (decision documented).

### US-E2 — Admin manages statuses (M)
- **Description (شرح):** Admins configure the status set (New, Under Review, Planned, In Progress, Done, Declined, …).
- **User story:** As an Admin, I want to configure statuses, so that the board reflects our real workflow.
- **Acceptance Criteria:** Given an Admin, When they add/retire a status, Then it is/ isn't offered for triage; default status for new requests is configurable and always valid.
- **Test cases:** add status; retire status; set default status; non-admin → 403.
- **Edge cases:** retiring the current default status (must pick a new default first); status attached to existing requests.

---

## Epic F — Settings & Configuration

> The assignment explicitly cares about **where** configuration lives, how it resolves between global defaults and per-user overrides, and how the frontend obtains it **without a chain of blocking requests on startup**.

### US-F1 — User profile & preferences (M)
- **Description (شرح):** Display name, avatar/initials, theme (light/dark/system), language, default list sorting/filters, email-notification preferences, account deletion.
- **User story:** As a User, I want to manage my profile and preferences, so that the app behaves the way I like.
- **Acceptance Criteria:** Given a User, When they change a preference, Then it persists and is applied on next load; theme=system follows OS; default sort/filter pre-applies on the list.
- **Test cases:** change theme → persists; change language → UI switches; set default sort → list opens sorted that way; update display name/avatar; request account deletion.
- **Edge cases:** invalid avatar upload type/size; language with no translation falls back; account deletion and what happens to authored content (documented); preference set before profile exists.

### US-F2 — Admin application settings + feature flag (M)
- **Description (شرح):** Registration policy (open / invite-only / domain-restricted), comments-require-approval, submission rate limits, and **at least one feature flag that visibly changes behavior** when toggled.
- **User story:** As an Admin, I want to adjust app-wide settings, so that I control policy and can roll behavior on/off.
- **Acceptance Criteria:**
  - Given registration policy = domain-restricted, When a user outside the domain tries to register, Then registration is refused.
  - Given comments-require-approval = ON, When a user comments, Then it is pending until an admin approves.
  - Given a submission rate limit, When exceeded, Then further submissions are refused with a clear message until the window resets.
  - Given the feature flag toggled, When the page reloads, Then the visible behavior changes accordingly.
- **Test cases:** each policy value enforced server-side; rate limit blocks after N; approval gate holds comments; feature flag ON vs OFF changes UI/behavior; non-admin edit settings → 403.
- **Edge cases:** rate-limit window boundary; changing registration policy with users already registered; flag toggled while users are mid-action; invite-only without an invite.

### US-F3 — Configuration resolution & non-blocking bootstrap (M)
- **Description (شرح):** Effective config = global defaults overlaid by user overrides. The frontend obtains it efficiently (single bootstrap payload / cached), never a waterfall of blocking calls on startup.
- **User story:** As a User, I want the app to start fast, so that I'm not staring at spinners while it fetches five things in sequence.
- **Acceptance Criteria:** Given app startup, When it loads, Then config + session are resolved in a single non-blocking bootstrap (not sequential blocking requests); Given a user override exists, Then it wins over the global default; Given no override, Then the global default applies.
- **Test cases:** bootstrap resolves in one round-trip; override beats default; default used when no override; config cached and not refetched per route; theme/language applied before first meaningful paint (no flash).
- **Edge cases:** config endpoint slow/unavailable → sensible defaults + degraded banner, app still usable; stale cache invalidation after admin changes a global default.

---

## Epic G — Admin Triage & Moderation

### US-G1 — Triage: set status & pin (M)
- **Description (شرح):** Admins change a request's status and pin/unpin important ones to the top.
- **User story:** As an Admin, I want to set status and pin requests, so that the board shows what's actually being worked on.
- **Acceptance Criteria:** Given an Admin, When they change status, Then it updates and is visible to all; When they pin, Then it stays at the top of the list regardless of sort; non-admin → 403.
- **Test cases:** change status → reflected; pin → top of list; unpin → normal order; multiple pins ordering is deterministic; non-admin → 403.
- **Edge cases:** pinning many items (ordering among pinned); pin interacts with filters (pinned but filtered out — documented behavior).

### US-G2 — Moderation: delete inappropriate content (M)
- **Description (شرح):** Admins delete inappropriate comments (and requests) and approve pending comments when approval is on.
- **User story:** As an Admin, I want to moderate content, so that the board stays usable and appropriate.
- **Acceptance Criteria:** Given an Admin, When they delete any comment/request, Then it is removed; When approval is on, Then admins see a queue and can approve/reject.
- **Test cases:** admin delete any comment → gone; approval queue lists pending; approve → visible+counted; reject → removed.
- **Edge cases:** moderating already-deleted content; approval queue pagination; author deletes a pending comment before moderation.

---

## Epic H — Platform, Deployment & Developer Experience

### US-H1 — One-command local run with seed data (M)
- **Description (شرح):** Documented commands bring the whole system (frontend, backend, DB, IdP) up locally with seed data.
- **User story:** As a reviewer, I want to run the whole system with a documented command and realistic seed data, so that I can evaluate it in minutes.
- **Acceptance Criteria:** Given a clean machine with the documented prerequisites, When I run the documented command, Then all services start healthy and seeded (admin + users + sample requests/votes/comments/categories/statuses).
- **Test cases:** `docker compose up` (or documented script) → all healthy; seed creates known admin + users + content; README commands match reality; tests run via a documented command.
- **Edge cases:** port conflicts documented; first-run IdP realm import is idempotent; seed is re-runnable without duplicating data.

### US-H2 — Containerization & environment-driven config (M)
- **Description (شرح):** Each service containerized; all config via environment, no secrets baked into images.
- **User story:** As an operator, I want environment-driven config, so that the same image runs in any environment.
- **Acceptance Criteria:** Given the images, When run with different env, Then behavior/config follows env; no secret is present in the image or repo.
- **Test cases:** image builds; env var changes DB/IdP endpoints; secret scan clean; healthcheck endpoints respond.
- **Edge cases:** missing required env → fail fast with a clear message; sane defaults for non-secret config.

### US-H3 — Kubernetes manifests (kind) (S)
- **Description (شرح):** Orchestrator-ready manifests; deployable to a local Kubernetes (kind/k3d/minikube).
- **User story:** As a reviewer, I want k8s manifests, so that I can judge the deployment approach.
- **Acceptance Criteria:** Given a local cluster, When manifests are applied, Then services come up with config via ConfigMaps/Secrets, probes, and the app is reachable via an ingress/port-forward.
- **Test cases:** `kubectl apply` → pods ready; liveness/readiness probes defined; config via ConfigMap/Secret; app reachable.
- **Edge cases:** image pull for local images (load into kind); resource requests/limits present; migration/seed as a Job.

### US-H4 — API specification (C, optional)
- **Description (شرح):** OpenAPI (or equivalent) describing the backend.
- **User story:** As a reviewer, I want an API spec, so that I can see the contract without reading all the code.
- **Acceptance Criteria:** Given the running backend, When I open the spec, Then endpoints, auth, request/response schemas, and error shapes are documented and match reality.
- **Test cases:** spec served/available; a sampled endpoint matches spec; auth documented.
- **Edge cases:** spec stays in sync (generated from code where possible).

---

## Epic I — Cross-cutting Non-Functional Requirements

### US-I1 — Validation & error handling (M)
- **Description (شرح):** Consistent validation (client + server) and a uniform error shape with actionable messages.
- **AC:** Invalid input → structured 400 with field messages; server errors → safe 500 without leaking internals; every endpoint validates its input.
- **Test cases:** bad payloads per endpoint → 400 with fields; forced error → 500 safe shape; validation messages are user-actionable.
- **Edge cases:** oversized payloads; wrong content-type; unexpected fields stripped/rejected.

### US-I2 — Security baseline (M)
- **Description (شرح):** Server-enforced authorization everywhere, no trivially exploitable endpoints, output escaping, parameterized queries, sensible CORS, security headers, rate limiting on sensitive routes.
- **AC:** Every mutating/admin endpoint checks identity+role server-side; stored content rendered escaped; queries parameterized; CORS restricted to known origins.
- **Test cases:** IDOR attempt (edit others' content) → 403; XSS payload stored → rendered inert; injection attempt → parameterized, safe; CORS from unknown origin blocked.
- **Edge cases:** auth on list vs detail vs mutation; mass-assignment protection; enumeration of ids.

### US-I3 — UX states: loading / empty / error + a11y + responsive (M)
- **Description (شرح):** Loading, empty and error states on every data view; keyboard accessible; responsive layout; actionable validation messages. (Explicitly graded — not "polish for later".)
- **AC:** Every list/detail has loading, empty, and error states; primary flows operable by keyboard; layout works on mobile and desktop; validation messages tell the user what to fix.
- **Test cases:** list while loading → skeleton/spinner; empty list → empty state with CTA; failed fetch → error state with retry; tab/enter through create+vote+comment; mobile viewport layout intact.
- **Edge cases:** slow network; partial failures (list ok, votes fail); focus management on dialogs; color-contrast in light/dark themes.

### US-I4 — Observability & health (S)
- **Description (شرح):** Health/readiness endpoints and basic structured logging.
- **AC:** `/health` + readiness respond; requests logged with correlation id; errors logged with context (no secrets).
- **Test cases:** health endpoints; log contains correlation id; error logged without leaking tokens.
- **Edge cases:** log volume under load; no PII/secret in logs.

---

## Required deliverable documents (graded)

| Doc | What it must contain |
|---|---|
| `README.md` | What it is, how to run, how to run tests, what works / what doesn't, the AI-commit marking convention. |
| `DECISIONS.md` | The decisions that mattered: context → options → decision → consequences (incl. architecture). |
| `SCOPE.md` | Built / deliberately not built / next-week plan / assumptions / how ambiguities were interpreted. |
| `AI_COLLABORATION.md` | Tooling & division of labor, working method, **3 worked examples** (prompt → output → shipped), failures, a rejection, attribution convention. **Highest-weighted deliverable.** |
| OpenAPI (optional) | API contract. |
| Deployment artifacts | Dockerfiles, compose, k8s manifests. |

---

## Suggested build order (dependency-aware — for the planning step next)

1. **Foundations:** repo + commit convention, backend skeleton (NestJS), DB (Postgres+Prisma), Keycloak realm, Docker Compose, config/bootstrap (US-F3), auth+roles (A1/A2), health (I4).
2. **Core domain:** Requests CRUD + list/filter/search/paginate (B1–B5), Voting (C1), Comments (D1–D2).
3. **Admin:** Taxonomy (E1/E2), Triage & moderation (G1/G2), Settings + feature flag (F2).
4. **User settings:** profile/preferences (F1).
5. **Cross-cutting hardening:** validation/security/UX states/a11y (I1–I3), OpenAPI (H4).
6. **Deployment:** containerization (H2), k8s manifests (H3), seed + one-command run (H1).
7. **Docs:** README / DECISIONS / SCOPE / AI_COLLABORATION, kept updated as we go (not at the end).

> Next step after you approve this breakdown: turn this into a concrete technical plan (architecture, module/service boundaries, data model, API surface, folder structure) within the best practices of Angular + NestJS + Postgres + Keycloak + Docker/K8s.
