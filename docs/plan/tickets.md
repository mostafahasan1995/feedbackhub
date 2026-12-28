# FeedbackHub: decisions, contracts and tickets

What to build, in which order, and how each piece is checked. How agents work is in `CLAUDE.md`. Deadline 31 Dec, submission 30 Dec.

## How you hand a ticket to an agent
- After T-00 the pack lives in the repo: `CLAUDE.md` (workflow and rules, loaded by every session), `docs/plan/tickets.md` (decisions, contracts, tickets) and `docs/design` (the prototype and how to use it).
- GitHub shows status only: one issue per ticket, one milestone per version.
- Before a ticket, set the effort for its level: `/effort high` for A, `/effort medium` for B and C. On Telegram: `effort high` or `effort medium`.
- Tickets run in groups (see Groups). One group = one branch = one PR = one implementer agent. At most two groups in flight. No ticket waits for a "go".
- The VPS session runs every ticket, so work continues when your PC is off (see "Where you run" in `CLAUDE.md`). `PC` marks a ticket that needs a browser or your hands: on the VPS the browser is headless in a container, and your by-hand steps come back to you as a replay list. `any` needs neither.
- Away from the PC: decide on Telegram, and make a tag by publishing a release on GitHub. The coordinator session merges a PR when CI is green and its review is clean.
- With the PC on: `git pull`, then from v0.1 on `docker compose --profile full up -d --build`, to see the result while the next ticket runs on the VPS.
- Feature tickets have part A (API, lane `any`) and part B (web and browser test, lane `PC`). One session may do both in one PR.
- Have the four risky PRs (T-04, T-12, T-16, T-17) reviewed by a session that did not write them.

## Groups
Approved by the owner on 24 Dec 2026, to finish three days early and leave time to try the app and understand it. The tickets keep their text, their order and their Accept lines.

| Group | Tickets | Day |
| --- | --- | --- |
| G1 API base | T-03, T-04, T-10 | Thu 24 Dec |
| G2 Web base | T-05, T-06 | Thu 24 Dec |
| G3 Running and deployment | T-07, T-08, T-16 | Fri 25 Dec |
| G4 Request board | T-11 to T-15 | Fri 25 Dec |
| G5 Settings, profile, taxonomy | T-17 to T-20 | Sat 26 Dec |
| G6 Extras | T-21 to T-25 | Sat 26 Dec |
| G7 Release check and documents | T-26 to T-28 | Sun 27 Dec |
| G8 Arabic names | T-30 | Sat 26 Dec |
| G9 Arabic names in the database | T-31 | Sun 27 Dec |
| G10 Sign-in and finish | T-33, T-29, T-32 | Sun 27 Dec |
| G11 Emails in our look | T-34 | Sun 27 Dec |
| G12 A lock that grows | T-35 | Sun 27 Dec |
| G13 Fixes from the last review | T-36, T-37 | Mon 28 Dec |

- T-29 (login theme) was cut on 24 Dec and is back since 26 Dec, by the owner's decision. T-09 (VPS demo) runs last, if time remains.
- G8 was added on 26 Dec 2026, after the owner tried the app on his PC. It runs on the PC, not on the VPS.
- G9 and G10 were added on 26 Dec 2026 by the owner, after the check of the app on the PC. They run at the same time in two working trees. Not built, by the same decision: live notifications, a cache, the VPS demo.
- G11 and G12 were added on 27 Dec 2026 by the owner, after he tried sign-in with GitHub, registration and the lock on his PC. They run on the PC, at the same time, in two working trees. The PC has one stack, so the two implementers take turns on it.
- G13 was added on 28 Dec 2026 by the owner, after two fresh reviewers had read the whole repo against the brief. T-36 and T-37 run at the same time in two working trees. They become v1.0.1.
- The owner makes the vote button visible by hand. No agent touches `apps/web/src/styles/vote.css`.
- 28 to 30 Dec: the owner tries the app, replays the by-hand steps and studies the decisions.

## Dates
The dates of the versions below are the latest dates. The groups aim to be earlier.
- v0.1 "It runs": Fri 25 Dec, T-00 to T-09.
- v0.2 "Core board": Sun 27 Dec, T-10 to T-15.
- v0.3 "Admin and settings": Tue 29 Dec, T-16 to T-25, T-29 and T-30.
- v1.0 "Submit": Wed 30 Dec, T-26 to T-28. Thu 31 Dec is buffer only.
- We cut scope, not quality. What is not merged on 29 Dec evening goes into SCOPE.md.
- Cut order: T-29 login theme → T-25 invites → T-24 Arabic → T-23 email → T-22 approval queue. T-09 (VPS demo) may slip; nothing waits for it.
- Sizes: S up to 1 hour, M about 2 hours, L about half a day (agent work plus your review).

## Workflow, rules and ticket levels
The workflow and the rules are in `CLAUDE.md`: roles, the 9-step group loop, rules, the reviewer's checklist, what to do when something goes wrong, deployment, and the notes for the PC and the VPS.

Ticket levels:
- A (session effort high, reviewer effort max): T-02, T-03, T-04, T-09, T-10, T-12, T-16, T-17, T-21, T-23, T-31, T-33, T-35, T-36.
- B (session effort medium, reviewer effort high): T-05, T-06, T-07, T-08, T-11, T-13, T-14, T-15, T-18, T-19, T-20, T-22, T-25, T-30, T-32, T-34, T-37.
- C (session effort medium, no reviewer; CI and you are the check): T-00, T-01, T-24, T-26, T-27, T-28, T-29.

## Frozen decisions
Agents do not re-decide these. The reasons are discussed with the owner; the agent writes them into DECISIONS.md, the owner approves them, and the document says so.
- Repo: one Git repo, three separate npm packages: `apps/api`, `apps/web`, `e2e`. No workspace tool: there is no shared code to justify one.
- Other paths: root `compose.yaml` and `.env.example`; `deploy/compose`, `deploy/keycloak`, `deploy/k8s`; `docs`.
- Versions: Node 24.22.2 on PC, Docker and CI; Angular 22.3 with TypeScript 6.0; NestJS 12.7; Prisma 7.10.1; PostgreSQL 17; Keycloak 26.8.4; k3d 5.9.0. Exact pins; an upgrade is its own ticket.
- API: NestJS modular monolith. Modules: identity, requests (with votes), comments, taxonomy, settings, notifications. A module uses another only through its exported service; a lint rule checks it.
- Web: Angular standalone components, signals, small signal stores in services (no NgRx), Transloco for runtime language switch. No component library: the app's own stylesheet comes from the design prototype and sits on native HTML controls (see Design). Angular CDK only where a behaviour needs it, and with the owner's yes. Content is plain text only.
- Auth: Keycloak. Login is required for the whole app. Browser: code flow + PKCE through keycloak-angular. API: checks every token with `jose` and reads roles from it. No auth code of our own.
- Roles live in Keycloak (realm roles `user`, `admin`). The app has no role editor.
- Data: PostgreSQL. `users.id` is the Keycloak `sub`. One vote per user by primary key. Counts are computed on read.
- Config: env for infrastructure, validated at boot; database for admin settings and sparse user overrides; resolved on the server; one `GET /api/bootstrap`.
- One origin: `/` web, `/api` API, `/auth` Keycloak. No CORS and no URLs in the web build.
- Deploy: multi-stage non-root images; compose for dev and VPS; Kustomize + k3d for Kubernetes; images built once per tag in CI.
- Tests: API tests on real PostgreSQL with real token checks; a role × route matrix; 5 browser journeys with an axe check.
- Git: trunk-based; merge commits only; Conventional Commits. Trailer `AI-Assisted: heavy` = an agent wrote most of the diff; `AI-Assisted: light` = the owner wrote it and AI helped; no trailer = no AI.

## Design
The owner's prototype is the source: `docs/design/prototype.html`. How to use it is in `docs/design/README.md`. Agents do not redesign.
- A ticket decides what is built. The prototype decides how it looks and moves. What only the prototype shows is not built.
- The token block (colours, fonts, radii, motion) is copied unchanged. Component class names and markup follow the prototype. Its script is never copied.
- Theme: light and dark through `light-dark()` and `color-scheme`. The user's choice sets `data-mode` on `<html>`.
- Fonts: Gabarito and Figtree from `@fontsource-variable/gabarito` and `@fontsource-variable/figtree`, served by the app. No request leaves our origin.
- Motion: only the prototype's (the vote hops and its number rolls, rows slide, dialogs and messages rise in, loading shimmers), in plain CSS and the Web Animations API. All of it is off under `prefers-reduced-motion`. Browser tests run with reduced motion.
- Status is never shown by colour alone: a circle fills with the status's progress.
- Designed but not built: the roadmap page; the sorts "most discussed" and "recently updated"; the "my votes" filter; counts beside filters; undo after delete; browser drafts; extra email switches; German and French; a second social provider; the avatar colour picker. The full list is in `docs/design/README.md` and goes into SCOPE.md.

## Contracts
URLs and identity:
- Public URL is `PUBLIC_URL`, in dev `http://localhost:8090`. Gateway: `/api/*` → api:3000, `/auth/*` → keycloak:8080, the rest → web:8080.
- Realm `feedbackhub`. Client `feedbackhub-web`: public, code flow + PKCE S256. Client `feedbackhub-api`: confidential service account with `manage-users`, used only for account deletion.
- Token issuer: `{PUBLIC_URL}/auth/realms/feedbackhub`. The API fetches keys from the internal Keycloak URL.
- Claims the API relies on: `sub`, `email`, `email_verified`, `name`, `realm_access.roles`, and `aud` containing `feedbackhub-api`.
- Dev seed users: `admin@feedbackhub.test` (admin), `alice@feedbackhub.test`, `bob@feedbackhub.test`. Their fixed UUIDs are the same in the realm file and the database seed.
- API env: `DATABASE_URL`, `PUBLIC_URL`, `OIDC_ISSUER`, `OIDC_JWKS_URI`, `OIDC_AUDIENCE`, `KEYCLOAK_ADMIN_URL`, `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`, `PORT`, `LOG_LEVEL`. The web build has no env.

Data model (ids are UUID, times are `timestamptz`):
- `users`: id, email, display_name, created_at.
- `categories` and `statuses`: id, name (unique, 1 to 24), name_ar (optional, unique, 1 to 24), is_active, sort_order. `statuses` also has is_default (exactly one true), color (`blue`, `amber`, `violet`, `pink`, `green`, `teal` or `grey`) and progress (0 to 100, or null for "closed without work", drawn crossed out). A request is open when its status has a progress below 100.
- `requests`: id, title (8 to 90), description (20 to 1200), category_id, status_id, author_id (null when the user is deleted), pinned, created_at, updated_at.
- `votes`: primary key (request_id, user_id), created_at. Removed with the request or the user.
- `comments`: id, request_id, author_id (null when the user is deleted), body (1 to 600), status (`visible` or `pending`), created_at, updated_at.
- `app_settings`: key, value (jsonb), updated_by, updated_at. `user_settings`: primary key (user_id, key), value (jsonb).
- Added only by their tickets: `outbox` (T-23), `invitations` (T-25).

API (all under `/api`; everything except health and the docs page needs a valid token):
- `GET /health/live`, `GET /health/ready`: public.
- `GET /docs` (the OpenAPI page, its files, `/docs-json` and `/docs-yaml`): public. It shows the shape of the API and no data. The owner approved this on 24 Dec 2026.
- `GET /bootstrap` → `{ user, settings, features, categories, statuses }`.
- `GET /requests?sort=new|top&status=&category=&q=&mine=&open=&page=&pageSize=` → `{ items, page, pageSize, total }`. Order: pinned, then the sort, then id. `open=true` keeps only open requests.
- `POST /requests`; `GET /requests/:id`; `PATCH /requests/:id` (author); `DELETE /requests/:id` (author or admin).
- `PUT` and `DELETE /requests/:id/vote` → `{ voteCount, hasVoted }`.
- `GET /requests/:id/comments?after=&limit=` → `{ items, total, next }` (T-37; before it, a plain array). The oldest first, 10 at a time, 50 at most. `total` counts what this user may see. `next` is the value for `after`, or null at the end. `POST /requests/:id/comments`; `PATCH /comments/:id` (author); `DELETE /comments/:id` (author or admin).
- `GET /requests/similar?title=` (behind the flag).
- `GET|PATCH /me`; `PATCH /me/settings`; `DELETE /me`.
- Admin only: `PATCH /admin/requests/:id`; `GET|PATCH /admin/settings`; CRUD on `/admin/categories` and `/admin/statuses`.
- Errors are `application/problem+json`: `status`, `title`, `detail`, `code`, and `errors[{ field, message }]` for validation.
- Codes: 400 validation, 401 no or bad token, 403 wrong role, not the owner or registration refused, 404 not found, 409 conflict, 429 limit reached.

Settings registry (one typed file: key, default, validator, `overridable`, `clientVisible`):
- App only: `registration.policy` (`open` or `domain_restricted`; T-25 adds `invite_only`), `registration.allowedDomains`, `comments.requireApproval` (false), `submissions.maxPerDay` (10), `features.similarRequests` (true).
- User may override: `ui.theme` (`system`), `ui.language` (`en`), `list.sort` (`new`), `list.status`, `list.category`, `notifications.emailOnComment` (true).
- Resolution on the server: code default → `app_settings` row → `user_settings` row.
- List page state: URL query → user default → global default.

Authorization:
- Deny by default: a global guard needs a valid token on every route; `@Public()` is used for health only. The docs page is not a route of ours, so the guard does not see it; the role matrix lists its paths.
- Admin routes check the role. Ownership is checked in the service against the token's user.
- The web hides what you may not do, but only the API decides.

## Coverage (brief → tickets)
- Journeys: sign in and out T-05; list, sort, filter, search, pages T-11; open, vote, comment T-12 to T-14; submit T-12; my request, edit, delete T-11 and T-12; profile and preferences T-18.
- Admin: recent requests, status, pin, delete a comment T-15; categories and statuses T-19; app settings T-17.
- User settings: display name, initials, theme, language, list defaults, email preference T-18 (with T-23, T-24); account deletion T-21.
- Admin settings: registration policy T-04, T-17, T-25; comment approval T-22; submission limit T-12, T-17; feature flag T-20.
- The config question (where it lives, how it resolves, how the web gets it): T-04, T-06, T-17, T-18.
- Stack: Angular T-05; Node API T-03; identity provider with password and social login T-02; database T-10; containers and Kubernetes T-03, T-05, T-07, T-16.
- Deliverables: history T-00; README T-27; DECISIONS, SCOPE, AI_COLLABORATION T-28; OpenAPI T-03; compose and manifests T-07, T-16.
- Design: prototype and guide T-00; stylesheet, fonts and shell T-05; states and messages T-06; each screen in its part B; login theme T-29.

## Stage 1: v0.1 "It runs" (Fri 25 Dec)
Order: T-00 → T-01 → T-02 → T-03 → T-04 → T-05 → T-06 → T-07 → T-08 → T-09. With a second lane, T-03 and T-04 run beside T-02.

### T-00 Repository and rules · you + agent · PC · S
- Needs: nothing.
- You, by hand, in the new project folder: `git init -b main`; `git config user.name` and `git config user.email` (the company reads them in every commit); `gh repo create feedbackhub --private --source . --remote origin`; `gh repo edit --enable-squash-merge=false --enable-rebase-merge=false --delete-branch-on-merge`.
- Agent, one commit each: (1) `.gitignore`, `.gitattributes` (`* text=auto eol=lf`), `.editorconfig`, README skeleton with the AI marker rule; (2) the AI backlog as received → `docs/backlog/v1-ai-generated.md` and `.pdf` (the Markdown source and its PDF, exactly as the first AI session produced them); (3) `CLAUDE.md` (the approved workflow), `.claude/agents/reviewer.md` (no edit tools; it follows the Review section of `CLAUDE.md`), `docs/plan/tickets.md` (this pack); (4) headings only for `DECISIONS.md`, `SCOPE.md`, `AI_COLLABORATION.md`, plus `.github/pull_request_template.md`; (5) the design: `docs/design/prototype.html` (an exact copy of the owner's prototype) and `docs/design/README.md` (how to use it); (6) the changes the design caused in this pack, so the history shows them; (7) the change that lets the VPS session run every ticket, in `CLAUDE.md` and this pack.
- Then: push, 4 milestones, one issue per ticket (title, milestone, link to its section).
- Accept: `git log --oneline` shows the seven commits in order; `gh repo view` says private; a fresh agent session in the folder can state the nine steps of the ticket loop without being told to read a file.
- Watch: the free GitHub plan has no branch protection on private repos. "CI green before merge" is your discipline, not a lock.
- Learn: trunk-based vs Git Flow; why merge commits and no squash; Conventional Commits; what `eol=lf` prevents between Windows and Linux.

### T-01 Tools and version check · agent · any · S
- Needs: T-00.
- Build, on the VPS, in `~/feedbackhub` (it exists since T-00): Node 24.22.2 from the official tarball in `~/tools`, first on PATH for the session only; `.nvmrc`; pull Keycloak 26.8.4, Mailpit, Caddy, `nginx-unprivileged`, PostgreSQL 17, the Node 24.22.2 image and the Playwright image, each pinned to a version tag.
- Read first, and note in `docs/ai-log/T-01.md` anything that differs from this pack: NestJS 11 → 12 migration guide; Prisma 7 upgrade guide; Keycloak 26.8 guides for hostname, reverse proxy and realm import; keycloak-angular 22 README.
- GitHub access on the VPS: the owner's token is already stored on the server. Use it the way the server session already does. Never print it, and never put it or the path to it in a brief, a log or the repo. `gh` as a single binary in `~/bin` is allowed.
- PC part, for the owner's local runs: Docker is enough from v0.1 on. Node 24.22.2 (portable zip) and k3d 5.9.0 in a tools folder are needed only for the by-hand replays.
- Accept: in the session `node -v` prints v24.22.2, and in a new shell it still prints the server's own version; `git push --dry-run` works without a prompt; `docker image ls` lists the images; DECISIONS.md has a "Versions" entry.
- Watch: never change PATH, shell start files or the system Node, on the VPS or on the PC: other programs use them. No nvm. If quay.io is blocked, `keycloak/keycloak` on Docker Hub is the same image.
- Learn: why exact pins; LTS vs latest; why Prisma 7.10 and not 8.0.

### T-02 Local stack and Keycloak realm · you + agent · PC · L (you: 75 minutes)
- Needs: T-01.
- Agent: root `compose.yaml` and `.env.example`: postgres (databases `feedbackhub`, `feedbackhub_test`, `keycloak`), keycloak, mailpit, gateway (Caddy) on port 8090. The gateway's web and API targets come from env, so one file serves host dev and full containers.
- You, by hand, in the Keycloak console at `http://localhost:8090/auth`: the realm; the two clients; the audience mapper; roles `user` (default) and `admin`; registration and verify-email on; SMTP to Mailpit; GitHub as identity provider with your own OAuth app; the three users.
- Agent: a minimal `deploy/keycloak/realm-feedbackhub.json` (only what you set; secrets as `${ENV}` placeholders), imported at start.
- Accept, after deleting the volumes and `docker compose up -d`: the discovery document under `/auth/realms/feedbackhub/.well-known/openid-configuration` shows the issuer from the contract; alice can sign in to the account console; a self-registered user gets the verify email in Mailpit; in the console, Clients → `feedbackhub-web` → Client scopes → Evaluate shows a token for alice with all six claims; `git grep` finds no secret.
- Watch: Keycloak imports a realm only when it does not exist yet: after editing the file, recreate the volume. A full export holds secrets: never commit it. Test what an unset placeholder does. Use the same start command here and in Kubernetes.
- Learn: the three OIDC roles (provider, client, resource server); code flow + PKCE and why not implicit or password grant; public vs confidential client; why Keycloak and not Authentik, Zitadel or code of our own.

### T-03 API skeleton · agent · any · L
- Needs: T-01 and any PostgreSQL 17 at `DATABASE_URL` (the compose file belongs to T-02).
- Build: `nest new` in `apps/api`; env schema validated at boot; global prefix `/api`; validation pipe (whitelist, reject unknown fields, transform); one exception filter → problem+json; JSON logs with a request id; Prisma with one schema file per module and a first migration (`users`); `/api/health/live` and `/ready`; OpenAPI at `/api/docs` and `npm run openapi` → `docs/openapi.json`; a lint rule for module borders; multi-stage non-root Dockerfile on `node:24.22.2-trixie-slim`; tests on `feedbackhub_test`; `npm run check` = lint + type check + tests; CI: lint, type check, tests with a postgres service, image build.
- Accept: lint and tests green; the image runs as non-root and answers `/api/health/live`; start without `DATABASE_URL` → exits non-zero and names the key; a cross-module import fails lint (paste the output); CI green.
- Watch: Prisma 7 is expected to need `prisma.config.ts`, a driver adapter (`@prisma/adapter-pg`) and an explicit client output. This comes from the planner's memory: confirm it in the 7.10 docs. Prisma downloads its migration engine at install: a failure there is the proxy. The image must also run `prisma migrate deploy` and the seed. Keep the test runner and linter that the CLI scaffolds.
- Learn: modular monolith vs microservices; fail-fast config; validation at the border; Prisma vs TypeORM vs Drizzle; liveness vs readiness.

### T-04 API auth, first login, bootstrap · agent · any · L
- Needs: T-03.
- Build: global guard with `jose`: signature by JWKS, issuer, audience, expiry, RS256 only; `@Public()`, `@Roles('admin')`, `@CurrentUser()`; the first authenticated request creates the user under `registration.policy` (admins always pass); settings registry with code defaults; `GET /api/bootstrap`; the role matrix test, plus a test that fails when a route has no matrix row.
- Accept, with tokens signed by a test key served as a local JWKS: no token, bad signature, wrong issuer, wrong audience, expired, `alg: none` → 401; valid → 200; user on an admin route → 403; domain policy with another domain or `email_verified: false` → 403 `registration_refused` with a reason; two parallel first requests create one user.
- Watch: `OIDC_ISSUER` (public URL, compared as text) and `OIDC_JWKS_URI` (internal URL) are two settings. `jose` 6 is ESM-only: if the test runner cannot load it, fix the runner config; never replace the check.
- Learn: each JWT check and the attack it stops; 401 vs 403; why roles come from the token; why the policy is enforced in the API; tokens in the browser vs a backend-for-frontend.

### T-05 Web skeleton and login · agent · PC · L
- Needs: T-02, T-04.
- Build: `ng new` in `apps/web` (standalone, zoneless, plain CSS); the design's stylesheet from `docs/design/prototype.html`: the token block unchanged, then base, buttons, fields and icons; the fonts from `@fontsource-variable/gabarito` and `@fontsource-variable/figtree`; light and dark through `light-dark()` and `color-scheme`; keycloak-angular (login required, PKCE S256, token sent only to `/api`); app shell as in the prototype: blue header with the logo, navigation, account menu with an initials avatar (its colour comes from the user id), logout; skip link, focus and page title on navigation; multi-stage Dockerfile on `nginx-unprivileged` with SPA fallback, cache and security headers; `npm run check` = lint + type check + tests; web jobs in CI.
- Accept: sign in as alice → shell with her initials; logout → Keycloak login page; a deep link such as `/requests/x` on the web image returns the app; the shell matches the prototype in light and dark, at 360 px and at 1280 px (four screenshots in the PR); the browser's network list shows no request to another origin; `ng lint`, `ng test`, `ng build` green.
- Watch: no URLs in environment files: everything is same-origin. Keep TypeScript 6.0. If the gateway cannot reach `ng serve`, start it with `--host 0.0.0.0`. Copy the prototype's styles and markup, never its script. Not verified: `ng build` may rewrite `light-dark()` for older browsers, so check both themes in the built app.
- Learn: signals and why no NgRx; standalone and zoneless; why no component library here, and when Angular Material would be the better choice; design tokens as CSS variables; where the access token lives in the browser and why not localStorage.

### T-06 Web foundation: bootstrap, states, theme, language · agent · PC · M
- Needs: T-05.
- Build: bootstrap store (signals) filled once at start from `/api/bootstrap`; shared state component (loading skeleton, empty, error with retry) and a message service (toasts in a polite live region), both as in the prototype; HTTP error interceptor that turns problem+json into a message or field errors; Transloco with `en.json`; a tiny blocking `theme-init.js` that applies the cached theme (`data-mode`), language and direction before first paint; pages "registration refused" (with logout) and "not found"; admin route guard.
- Accept: exactly one `/api/bootstrap` call at start; reload in dark theme shows no light flash; a refused user lands on the refusal page; a user who opens an admin URL gets "not found"; the three states and a message match the prototype in both themes; unit tests for the store, the interceptor and the guard.
- Watch: the local cache is only a first-paint hint. The server answer always wins.
- Learn: how the app starts without a chain of blocking requests; why Transloco and not Angular's build-time i18n; why hiding a menu is not security.

### T-07 Full stack, seed, first browser test · agent · PC · M
- Needs: T-06.
- Build: compose profile `full` (api, web, a one-off `migrate` step before the API); seed command with the three users; package `e2e`: Playwright config (base URL from env, Edge on Windows, Chromium in CI, reduced motion), login helper through the real Keycloak page, journey 0 "sign in, see the shell, sign out", an axe check; CI job on `main` and tags: full stack + e2e.
- Accept, on a clean clone: `cp .env.example .env`; `docker compose --profile full up -d --build`; open `http://localhost:8090` and sign in; `npm run e2e` green locally and in CI.
- Watch: wait for health, not for time. Keycloak may need 90 seconds in CI. The free plan has 2,000 CI minutes a month, so e2e does not run on every push.
- Learn: the test pyramid here and why; compose profiles; "build once, run anywhere".

### T-08 Release pipeline and tag v0.1.0 · you + agent · PC · S
- Needs: T-07.
- Agent: workflow on tags `v*`: build both images once and push them to the GitHub registry as `:vX.Y.Z`; `deploy/compose/compose.release.yaml` that runs images instead of builds.
- You, by hand: `git tag -a v0.1.0 -m "It runs"`; `git push origin v0.1.0`; short release notes.
- Accept: the workflow is green; the stack runs from pulled images only.
- Watch: not verified: the registry's storage limit for private images on the free plan. Fallback: the workflow sends the images to the server with `docker save` over SSH.
- Learn: tags and semantic versions; immutable images; why the server never builds.

### T-09 VPS demo (bonus, 3-hour limit) · VPS session + you · any · M
- Needs: T-08 and a public hostname from you.
- Build: `~/feedbackhub` with the release compose file and a `.env` that exists only on the server (strong secrets, real `PUBLIC_URL`, non-dev passwords for the seed users); memory limits, about 2 GB in total; an additive route on the edge proxy; `/auth/admin` closed from outside; `docs/deploy-vps.md` with the update command.
- Accept: `https://<host>/` signs in; `/api/health/ready` is 200; `/auth/admin` is not reachable from the internet; `docker ps` for the other apps is the same before and after.
- Watch: after 3 hours, stop and write what blocked into SCOPE.md. The link must not show the IP.
- Learn: reverse proxy and TLS termination; why secrets stay on the server; rollback = the previous tag.

## Stage 2: v0.2 "Core board" (Sun 27 Dec)
Order: T-10 → T-11 → T-12 → T-13 and T-14 (side by side is fine) → T-15.

### T-10 Core schema · agent · any · M
- Needs: T-04.
- Build: one migration: `categories`, `statuses`, `requests`, `votes`, `comments`; default rows from the design (statuses New, Under review, Planned, In progress, Done and Declined, with the colours blue, amber, violet, pink, green and grey and the progress 0, 25, 50, 75, 100 and none; New is the default; categories Bug, Feature, Improvement and Question); list indexes; `pg_trgm` with a trigram index on title and description; bootstrap returns active categories and statuses; the seed adds demo requests (the prototype's sample titles and descriptions), votes and comments.
- Accept (database tests): a second vote by the same user is refused by the database; a second default status is refused; deleting a user keeps their requests and comments without an author and removes their votes; deleting a request removes its votes and comments; a second `prisma migrate dev` creates no new migration.
- Watch: declare the trigram index in the Prisma schema, or the next migration drops it. Schema changes happen only in tickets that name them, so two agents never edit the schema together.
- Learn: a constraint vs "check then insert"; computed counts vs stored counters; `SET NULL` vs `CASCADE`.

### T-11 Requests list · agent · A any, B PC · L
- Needs: T-10, T-06.
- A: `GET /api/requests` as in the contract; page size 10 by default, 50 at most; `hasVoted`, vote count and visible-comment count in the same query.
- B: the board as in the prototype: filters at the side (everyone or my requests, status, category), search box (300 ms debounce, `/` focuses it, matches are marked), sort select, request rows with the status circle, numbered pager; rows slide to their new place when the order changes. Last step: the chart of the five most voted open requests above the list. The view state lives in the URL; with an empty URL the defaults come from the bootstrap settings.
- Accept: API tests: both sorts, pinned first, every filter, search, `mine`, `open`, no item twice across pages, `pageSize=1000` → 400; web tests: URL ↔ state both ways; e2e journey 1: filter, search, go to page 2, reload → same view.
- Watch: one list query, not one query per row (paste the SQL log once). `sort` is checked against a fixed list and never reaches SQL as text. If the ticket runs late, leave the chart out, say so in the PR and open an issue for it.
- Learn: offset vs cursor pagination and the tie-breaker; why the state is in the URL; SQL injection and what stops it here.

### T-12 Submit, open, edit, delete a request · agent · A any, B PC · L
- Needs: T-11.
- A: `POST /api/requests` (author from the token, default status); `GET /api/requests/:id`; `PATCH` (author; title, description, category); `DELETE` (author or admin); limit `submissions.maxPerDay`, counted in the database over the last 24 hours → 429 with `Retry-After`.
- B: the prototype's "New request" dialog (native `<dialog>`, inline messages, a counter on the title, category chips, no double submit); the request page with the progress track; edit in place; delete with a confirm dialog; focus goes to the first invalid field.
- Accept: a body with `authorId`, `statusId` or `pinned` → 400; another user's PATCH or DELETE → 403; retired category → 400; request number 11 in 24 hours → 429; two parallel submits at the limit → one passes; e2e journey 2: submit → find it in "My requests" → edit → delete.
- Watch: count and insert in one transaction with a per-user advisory lock. Content is plain text: no `innerHTML`.
- Learn: mass assignment; ownership checks on the server; XSS and plain text; why the limit is in the database and not in memory.

### T-13 Votes · agent · A any, B PC · M
- Needs: T-12.
- A: `PUT` and `DELETE /api/requests/:id/vote`, both idempotent.
- B: the prototype's vote button (the bubble shape) on list and detail with `aria-pressed`; on a vote it hops and its number rolls; optimistic update, rolled back with a message when the call fails.
- Accept: PUT twice → count 1; DELETE twice → count 0 and no error; 20 parallel PUTs by one user → count 1; missing request → 404; a web test for the rollback.
- Learn: idempotency; why PUT and DELETE and not a toggle POST; optimistic UI.

### T-14 Comments · agent · A any, B PC · M
- Needs: T-12.
- A: list oldest first, add, edit own, delete own; an admin deletes any.
- B: comments on the request page as in the prototype: list, add form, inline edit, delete confirm, empty state.
- Accept: another user's edit or delete → 403; admin delete → 204; the list's comment count follows; e2e journey 3: open a request → vote → comment → edit → delete.
- Learn: authorization = role + ownership; the UI check is comfort, the API check is security.

### T-15 Admin: status, pin, moderation · agent · A any, B PC · M
- Needs: T-13, T-14.
- A: `PATCH /api/admin/requests/:id` (`statusId`, `pinned`), admin only.
- B: the prototype's "Triage" box on the request page (status, pin, delete; no category change) and "Delete" on every comment, shown to admins only; a "Recent" link = the list sorted by newest.
- Accept: user token → 403 on every admin route; a pinned request is first in both sorts; a retired status is refused; e2e journey 4 as admin: change status, pin, delete a user's comment.
- You: tag `v0.2.0` by hand. From here there is always a version you can submit.
- Learn: role-based access from token claim to guard to screen.

## Stage 3: v0.3 "Admin and settings" (Tue 29 Dec)
Order: T-16 first (beside T-17 with a second lane) → T-17 → T-18 → T-19, T-20, T-21 → then T-22 to T-25 and T-29 while time remains.

### T-16 Kubernetes manifests and proof · agent + you · any (CI proves it) · L
- Needs: T-08. It can start any time after v0.1.
- Build: `deploy/k8s/base` with Kustomize: namespace; ConfigMap for plain env; Deployments for api, web, keycloak, mailpit; StatefulSet with a volume claim for postgres; Services; one Ingress for `/api`, `/auth`, `/`; `prisma migrate deploy` as init container of the API; seed as a Job; startup, readiness and liveness probes; requests and limits; non-root. `overlays/local`: image tags and a Secret generated from an untracked env file.
- CI job on `main` and tags: create a k3d cluster, import the images, `kubectl apply -k`, wait for the rollouts, run journey 0 against it.
- You, by hand, once on the PC with compose stopped: `k3d cluster create fh -p "8091:80@loadbalancer"`; `kubectl apply -k deploy/k8s/overlays/local`; `kubectl get pods -n feedbackhub -w`; open `http://localhost:8091`; delete the api pod and watch it return; `k3d cluster delete fh`.
- Accept: the CI job is green; no secret value in git; the app works after the pod restart.
- Watch: Kustomize cannot read files outside its folder: give the realm file and the database init script their own small kustomization. Keycloak's health is on port 9000 under `/auth/health`; give it a long startup probe. k3d ships Traefik: a plain Ingress is enough. In-cluster postgres is for the demo: DECISIONS says production would use a managed database.
- Learn: Deployment vs StatefulSet vs Job; ConfigMap vs Secret; the three probes; requests vs limits; Kustomize vs Helm; init container vs Job for migrations; k3d vs kind vs minikube.

### T-17 Settings: storage, resolution, admin page · agent · A any, B PC · L
- Needs: T-15.
- A: migration `app_settings`, `user_settings`; the settings service resolves code default → app setting → user override; `GET|PATCH /api/admin/settings` with a validator per key; registration policy and submission limit now read from the database; bootstrap returns the resolved client-visible keys.
- B: admin settings page as the prototype's "Rules and features": registration policy with allowed domains, comment approval, submissions per day, feature flag, global defaults for theme, language and list; clear success and error feedback.
- Accept: tests of the resolution order for every overridable key; unknown key or wrong type → 400; user token → 403; a changed limit applies to the next request without a restart; with the domain policy a new user from another domain is refused while existing users keep working.
- Watch: no in-memory cache of settings: two API replicas would disagree. Read per request and say so in DECISIONS.
- Learn: the three config layers (env, app settings, user overrides), which is the question the brief asks directly; sparse overrides; why no cache.

### T-18 Profile and preferences · agent · A any, B PC · M
- Needs: T-17.
- A: `GET|PATCH /api/me` (display name, 2 to 40 characters); `PATCH /api/me/settings` with `{ key: value }`, where `null` removes the override; overridable keys only.
- B: the prototype's "Preferences" page: display name with initials preview; theme, language, default sort and filters, email on comment. Each shows "default" or "yours" with a reset. Theme and language apply at once.
- Accept: an app-only key → 400; reset removes the row; reload keeps the theme with no flash; the list opens with my default sort unless the URL says otherwise; e2e journey 5: change theme and default sort → reload → still applied → reset.
- Learn: the resolution order on a live example; why "reset" deletes a row and does not copy the default.

### T-19 Categories and statuses admin · agent · A any, B PC · M
- Needs: T-17.
- A: `/api/admin/categories` and `/api/admin/statuses`: add, rename, reorder, retire and restore, delete only when unused (409 with the count), set the default status; a status also takes a colour and a progress.
- B: the prototype's "Categories and statuses" page with one shared list component; a status row also sets its colour and progress.
- Rule (the owner, 24 Dec 2026): the last category in use can be neither retired nor deleted → 409, also when two admins act at the same moment.
- Accept: duplicate name → 409; delete while used → 409; a retired category leaves the submit form and stays on old requests; the default status cannot be retired; switching the default is one transaction.
- Learn: retire vs delete; referential integrity; 409 vs 400.

### T-20 Feature flag: similar requests · agent · A any, B PC · M
- Needs: T-17.
- A: `GET /api/requests/similar?title=`: top 5 by trigram similarity, from 3 characters; flag off → 404 `feature_disabled`.
- B: the prototype's box "Someone may have asked already" under the title field while typing, with links only; hidden when the flag is off.
- Accept: API and web tests with the flag on and off; the admin switches the flag and, after a reload, the panel appears or disappears.
- Learn: what a feature flag is; why it is checked on both sides; trigram similarity in one sentence.

### T-21 Account deletion · agent · A any, B PC · M
- Needs: T-18.
- A: `DELETE /api/me`: in one transaction delete the user row (votes and overrides go with it; authored content stays without an author), then delete the Keycloak user with the `feedbackhub-api` service account. Keycloak fails → roll back and answer 502. Admins are refused with 409.
- B: "Delete account" on the Preferences page, confirmed by typing DELETE as in the prototype; then logout; old content shows "Deleted user".
- Accept: tests with a fake identity-admin client: success, and Keycloak failure → nothing deleted; one manual run against real Keycloak pasted in the PR: that user cannot sign in again.
- Watch: the service account has only `manage-users`; its secret comes from env.
- Learn: client-credentials flow vs code flow; what "anonymise" means here; the one case where the two systems can still disagree.

### T-22 Comment approval queue · agent · A any, B PC · M · cut 5th
- Needs: T-17.
- A: with `comments.requireApproval` on, a non-admin comment is saved as `pending`, visible only to its author and admins; `GET /api/admin/comments?status=pending`; `POST /api/admin/comments/:id/approve`; an edit by a non-admin goes back to `pending`; counts use visible comments only.
- B: the prototype's label "Waiting for approval" on a pending comment, for its author; an admin page "Triage" with the queue: approve and delete.
- Accept: other users never receive a pending comment (an API test, not only the UI); the count ignores pending; setting off → comments are visible at once.
- Learn: moderation is a state filtered on the server, not something the screen hides.

### T-23 Email on a new comment · agent · any · L · cut 4th
- Needs: T-18.
- Build: migration `outbox`; when a comment becomes visible on someone else's request and that author's resolved `notifications.emailOnComment` is true, an outbox row is written in the same transaction; an in-process worker polls, locks rows with `FOR UPDATE SKIP LOCKED`, sends by SMTP to Mailpit, retries with backoff up to 5 times.
- Accept: tests with a fake mailer: one email per comment; none for my own comment; none when the preference is off; a failed send is retried; two workers never send the same row; one manual check: the email is in Mailpit.
- Learn: the transactional outbox; why not send inside the request; why no queue service yet; at-least-once delivery.

### T-24 Arabic and right-to-left · agent + you · PC · M · cut 3rd
- Needs: T-18.
- Build: `ar.json` with every key; the language switch sets `lang` and `dir` on `<html>`; CSS uses logical properties: fix the places listed under "Right-to-left" in `docs/design/README.md`.
- You: read the Arabic text once.
- Accept: a test fails when a key is missing in either file; e2e: switch to Arabic → `dir="rtl"`, list and form are mirrored and usable; reload keeps it with no flash.
- Learn: runtime vs build-time i18n; logical CSS properties.

### T-25 Invite-only registration · agent · A any, B PC · M · cut 2nd
- Needs: T-17.
- A: migration `invitations`; `GET|POST|DELETE /api/admin/invitations`; policy value `invite_only`: the first login needs `email_verified` and a pending invitation for that email, which is then marked accepted.
- B: admin page to add and remove invitations; the policy option appears in settings.
- Accept: not invited → 403 and the refusal page; invited → created once; an accepted invitation cannot be used by another account.
- You: tag `v0.3.0` on 29 Dec evening with whatever is merged by then.
- Learn: why the policy is checked at first login in the API; verified email as a precondition.

### T-29 Keycloak login theme · agent · PC · S · cut 1st
- Needs: T-07. Limit: 90 minutes.
- Build: a login theme `feedbackhub` in `deploy/keycloak/themes` that extends Keycloak's default login theme and changes only CSS: the design's colours and logo, system fonts, no template changes; compose mounts the folder into the Keycloak container; the realm file names it as the login theme.
- Accept: the sign-in, register and reset-password pages show the design's colours and logo; sign-in by password and by GitHub still works; the browser journeys are green.
- Watch: theme folders and properties come from the Keycloak 26.8 theme guide, never from memory. Keycloak imports a realm only when it does not exist yet: recreate its volume to see the change. Kubernetes keeps the default theme: say so in SCOPE.md. After 90 minutes, stop and write what blocked into SCOPE.md.
- Learn: why the sign-in page belongs to the identity provider and the app never sees a password.

### T-30 Arabic names for the built-in categories and statuses · agent + you · PC · S
- Needs: T-24. Added on 26 Dec 2026, after the owner tried the Arabic page on his PC: the names of categories and statuses stayed English. This replaces the choice of T-24 that these names are only data.
- Build: web only, no API change and no migration. A group `names` in `en.json` and `ar.json` holds the ten names that the migration `core` puts into the lists: Bug, Feature, Improvement, Question; New, Under review, Planned, In progress, Done, Declined. One pipe gives a name from this list in the language of the page, and every other name unchanged. Use it wherever the name of a category or a status is shown: the status name, the progress steps, the status list of the triage box, the list defaults in the settings, the filters, the request row, the request page and the request form. The admin page "Categories and statuses" keeps the stored names, because the admin edits them there.
- Arabic: Bug: خطأ. Feature: ميزة. Improvement: تحسين. Question: سؤال. New: جديد. Under review: قيد المراجعة. Planned: مخطط له. In progress: قيد التنفيذ. Done: مكتمل. Declined: مرفوض.
- You: read the ten Arabic words.
- Accept: a pipe test: a built-in name comes back in Arabic on the Arabic page and in English on the English one; a name that an admin added or changed, `{{title}}` and `constructor` come back unchanged; e2e: on the Arabic page the status filter reads "مخطط له"; the English journeys pass without a change; SCOPE.md says that only the ten built-in names are translated.
- Watch: the text of a user never becomes a translation key or a placeholder (T-13). The match is the exact English name: a renamed "Planned" is shown as written.
- Learn: translating at display time or changing the data; why a list that admins edit needs one name per language to be translated in full.

### T-31 Arabic names in the database · agent + you · any · L
- Needs: T-30. Added on 26 Dec 2026 by the owner: the app has two languages, so an admin who adds a category or a status must be able to give it an Arabic name. This replaces the fixed list of T-30.
- Build, API: a second, optional name `nameAr` for each category and status. A forward migration adds the column, with the same length and trim checks as `name` (1 to 24 characters) and unique in its list, and fills the ten built-in rows with the words of T-30, only where the English name is still the built-in one. Every answer that holds a category or a status holds `nameAr` too (null when empty). The admin routes accept it for add and change; null or an empty text removes it.
- Build, web: the Arabic page shows `nameAr`, or `name` when it is empty; the English page always shows `name`. One place in the code decides this. The fixed list and the group `names` of T-30 go away. On the admin page "Categories and statuses", add and edit have a second field "Arabic name", not required, right to left, with its own messages; both names are always visible there. On that page the category rows get the height of the status rows.
- You: read the ten Arabic words, then add one category with both names on the PC.
- Accept: migration on a database with the demo data and with a renamed built-in row: the ten words are filled in, the renamed row stays empty, no row is lost; API: duplicate `nameAr` in the same list → 409, also in parallel; 25 characters → 400; a `user` gets 403; web: a new category with both names shows the right one on each page, without a reload after a language switch; without an Arabic name the English one is shown; e2e: an admin adds a category with an Arabic name, and the Arabic page shows it in the form and in the filter; SCOPE.md loses the known limit of T-30.
- Watch: the name is still a user's text: never a translation key, never a placeholder (T-13). Two people edit rarely, but the lock of T-19 stays. Emails stay in English and use `name`. The search does not change.
- Learn: one name per language as a column or as a table of translations, and when the table is worth it; why a migration may fill data.

### T-32 Finishing pass · agent · PC · M
- Needs: T-30. Added on 26 Dec 2026, from screenshots of the app beside the prototype. A fixed list, no new design and no new motion:
  1. Hover for tabs, choices, pinned rows and the columns of the chart, with the colours that are there.
  2. The Triage page says what it is for, and has an empty state while approval is off, with a link to the setting.
  3. "Recent" is marked as the current page when it is open, and "Board" is not. When both would open the same view, only one of them is there.
  4. At 360 px a cut row of tabs shows that it scrolls, and the account menu does not cover the links while it is closed or hides nothing that is needed while it is open.
  5. Demo data: about eight more colleagues who vote, so the chart and the list have a shape. They are in the database only; still only three people can sign in.
- Accept: each point has a test or a picture before and after in the log; axe finds nothing; nothing scrolls sideways at 360 px; the browser journeys are green, and a number in a journey changes only because of point 5.
- Watch: `vote.css` belongs to the owner. The seed never changes a row that is there. Under `prefers-reduced-motion` nothing moves.

### T-33 Sign-in protection · agent · any · M
- Needs: T-02. Added on 26 Dec 2026 by the owner. It ends the known limit "Keycloak has its defaults".
- Build, in the realm file only: a lock for some minutes after several wrong passwords, which ends by itself; a password policy with a minimum length, and not the same as the username or the email; "Forgot password" by email. Say in DECISIONS.md which numbers and why, and what a lock costs: somebody can lock another person out for that time.
- Accept: a browser test or a script in the log for each: the right password is refused during the lock and works after it; a short password is refused with a message a person can act on; "Forgot password" sends an email to Mailpit, and the new password works while the old one does not. An unknown address gets the same answer as a known one. The demo users still sign in, on Compose and on Kubernetes. README and SCOPE.md no longer name the old limit.
- Watch: the names of the settings come from the installed Keycloak 26.8.4, never from memory. The realm file is read only on an empty database. The passwords in `.env.example` must pass the policy. A lock must not make the browser journeys depend on their order.
- Learn: a temporary or a permanent lock; why a long password beats rules about signs.

### T-34 Emails in the look of the board · agent · PC · S
- Needs: T-29. Added on 27 Dec 2026 by the owner, after he tried sign-in with GitHub and registration on his PC: the emails that Keycloak sends still have Keycloak's plain look.
- Build: an email theme `feedbackhub` beside the login theme in `deploy/keycloak/themes`. It extends Keycloak's own email theme and changes only the frame of the HTML email: the name of the board, the design's colours, system fonts, and room around the text. Keycloak's texts and the text-only part stay as they are. The realm file names it as the email theme.
- Accept: a browser test or a script in the log, against a stack from an empty database: the HTML part of the email "confirm your address" and of the email "new password" in Mailpit has the frame, and its link still does its work; the text part still holds the link; the browser journeys are green. README and SCOPE.md say that Keycloak's emails have the look, that the app's own email about a comment is text only, and that Kubernetes keeps Keycloak's own emails.
- Watch: the names of the folders, templates and properties come from the theme files inside the installed Keycloak 26.8.4, never from memory. Mail programs ignore most CSS: styles in the tags, no web font, no picture from the internet. Keycloak imports a realm only when it does not exist yet. The email of the app (T-23) does not change.
- Learn: why an email is styled in its tags; why only the frame is ours and the texts stay Keycloak's.

### T-35 A short first lock that grows · agent · any · S
- Needs: T-33. Added on 27 Dec 2026 by the owner, after he tried the lock on his PC. It replaces the numbers of T-33 (5 minutes, then 10, then 15), which he had approved on 26 Dec.
- Build, in the realm file only: the lock starts at the fifth wrong password and lasts 1 minute. Every further wrong password makes it one minute longer, so the tenth gives 6 minutes. It is never longer than 15 minutes, and it still ends by itself. DECISIONS.md gets the new numbers, the reason for a short first lock that grows, and the day the owner changed them. README says what a person sees, and that a submit with an empty password box is refused but not counted. SCOPE.md says under "Trimmed on purpose" that a limit on the requests of one address belongs to the proxy in front, and why it is not in the gateway.
- Accept: a script in the log, through the real sign-in form, against a stack from an empty database: the account is locked for 60 seconds after the 5th wrong password, 120 after the 6th and 360 after the 10th, and never for more than 900; the right password is refused during a lock and works after it; a submit with an empty password does not change the count. The browser journeys are green. README, SCOPE.md and DECISIONS.md name the new numbers and no old one.
- Watch: the names and the meaning of the settings come from the installed Keycloak 26.8.4: measure, do not compute. If Keycloak cannot give these numbers, stop and report what it can give. The realm file is read only on an empty database. A lock must not make the browser journeys depend on their order. The password rules do not change.
- Learn: a lock in steps of five, or one that grows with every wrong password; what a limit on requests needs, and where it belongs.

## Stage 4: v1.0 "Submit" (Wed 30 Dec)

### T-26 Release check, no new features · agent + you · PC · M
- Needs: v0.3.0.
- Run and fix only: all test suites; the 5 journeys with an axe check on each main page; a keyboard-only pass through every journey; every page at 360 px; every screen beside the prototype, in light and dark; `npm audit --omit=dev` for both apps; a secret scan over the whole history; the response headers of the web image; `docs/openapi.json` is current.
- Accept: a checklist in the PR with the real output of each line; every open finding is fixed or written into SCOPE.md.
- Learn: what you checked before you called it done, and how you can show it.

### T-27 README on a fresh clone · agent + you · any · M
- Needs: T-26. Best run by a session that has never seen the project.
- Build: README: what it is; exact prerequisites with versions; run in three commands; seed users; tests; Kubernetes with k3d; social login with your own OAuth keys; the AI commit marker rule; known limits.
- Accept: the session follows only the README on a clean clone and reaches a signed-in page and green tests; every command in the README was run as written.
- Learn: the reviewer's first ten minutes set the tone.

### T-28 Final documents and v1.0.0 · you + agent · PC · L (you: 2 hours)
- Needs: T-27.
- DECISIONS.md: one entry per frozen decision: context, options, choice, cost, when to revisit. The reasons come from the discussion between you and the agent; the agent writes, you approve, and the document says so. A sentence marked as your own words stays yours.
- SCOPE.md: built; cut and why; trimmed (multi-tab logout, concurrent edits, large-data tuning, degraded-config banner, generated API client, metrics and tracing, avatar upload, role editor); designed but not built (the list in `docs/design/README.md`); next steps.
- AI_COLLABORATION.md, written from `docs/ai-log/`: 6.1 tools and who did what, said plainly (one model wrote the first backlog, a second reviewed it and wrote these tickets, other sessions wrote code, you decided and reviewed; say also how the design prototype was made); 6.2 the method (`CLAUDE.md`, this pack, briefings, the reviewer agent, the PR gate); 6.3 three real examples with prompt, first output and what shipped; 6.4 real failures; 6.5 one real rejection; 6.7 the marker rule.
- Accept: every claim links to a commit, a PR or a log file; nothing is invented; `git log --grep "AI-Assisted: heavy"` matches what the README says; tag `v1.0.0`; reviewers invited.

## After v1.0.0: v1.0.1 (Mon 28 Dec)

### T-36 Fixes from the last review: API and running · agent · any · M
- Needs: v1.0.0.
- Build, search: `q` finds Arabic text also when it is typed without hamza, vowel signs or tatweel: the same letter in its forms counts as one (أ إ آ ٱ and ا; ى and ي; ة and ه; ؤ and و; ئ and ي). Both sides, the stored text and `q`, go through the same rule. It lives in one place, in the database. The search still uses an index. Only the comparison changes: the stored text and the answer stay as they were written.
- Build, name: the first sign-in keeps the rule of `PATCH /me` for a display name. A longer name from the token is cut to 40 whole characters. A name that has nothing usable becomes the part of the address before the @, under the same rule. Nobody is refused because of a name.
- Build, account deletion: an invitation that is still open for the address of the deleted account goes too, in the same transaction, only when the token says that the address is confirmed.
- Build, running: in `deploy/compose/compose.release.yaml` the long-running services come back after a crash or a restart of the machine. `migrate` runs once, as before. `compose.yaml` does not change.
- Build, documents: README says what the demo data command really does to rows that were deleted. SCOPE.md, "Known limits": no limit on the number of comments of one person. DECISIONS.md: the search, and what the deletion takes along.
- Accept: a request with "إضافة الوضع الليلي" in its title is found by "اضافة", "إضافة" and "إضافةً", and one with "اضافه" by "إضافة"; the same for the description; "%" and "_" are still plain signs; English search is as before; a `q` of only vowel signs does not fail. `EXPLAIN` with `enable_seqscan` off shows the index. The migration runs on a database with data, and `prisma migrate diff` from the migrated database to the schema is empty. A first sign-in with a name of 501 characters gives 40, one with only spaces or invisible signs gives the part before the @. After `DELETE /me` no invitation with this address is left, in any case of letters; the invitation of another person stays; with an address that is not confirmed the open invitation stays. `docker compose config` shows the restart rule on every service except `migrate`.
- Watch: Prisma may not be able to describe the index: then a second `prisma migrate dev` would drop it. Prove that it does not. "Similar requests" does not change.
- Learn: why the rule must be the same on both sides; an index on an expression or a generated column; why a function in an index must be immutable.

### T-37 Fixes from the last review: web, and comments in pages · agent · any · L
- Needs: v1.0.0. It runs beside T-36. T-36 is merged first.
- Build, comments: the route as in the contract above, with a position that stays right when a comment is added or deleted between two pages. The request page shows the first 10, and "Load more" while there are more. The heading shows the number of all. A new comment of mine is on the screen at once, also when others before it are not loaded; it is never there twice, and the order is right once all are loaded. Loading more keeps the keyboard focus at a useful place, tells a screen reader, and an error leaves the loaded ones on the screen with a way to try again.
- Build, session: when the session has ended, a submit does not throw away what was typed. The page stays, and the message "Your session has ended" is seen. The first sign-in still goes to the sign-in page by itself.
- Build, back: the browser's Back from a request brings the board back at the place where it was. The link "All requests" goes back to the last view of the board (sort, filters, search, page), and to the plain board when there was none.
- Build, small: a request that was deleted somewhere else shows the "not there any more" state when an action on it answers 404. "My requests" in the account menu shows all of my requests, whatever the default filters are.
- Build, tests: a browser test for the first journey of the brief: register from the app, confirm the address, land on the board. SCOPE.md no longer says that comments have no pages, and the number of browser tests in DECISIONS.md is right.
- Accept: an API test for each point of the route: 25 comments come as 10, 10 and 5 with none twice and none missing, also when one of the first page is deleted in between; a pending one of somebody else is in neither `items` nor `total`; a broken `after` or `limit` gives 400. Browser tests: load more; Back restores the place at 1280 px and at 360 px; "All requests" keeps `?sort=top&page=2`; a comment that was typed in an ended session is still there after the submit, and the message shows. Each of them fails on v1.0.0. English and Arabic texts for everything new.
- Watch: keycloak-js marks what is needed for the session as private: look for a public way in the installed version first, and say which one it is. "Try again" on the board must still make sense after the session has ended. The animation of the rows and the focus on the heading run at the same moment as the restored place.
- Learn: pages by number or by position; what a single-page app has to do by hand that a browser does for a page.
