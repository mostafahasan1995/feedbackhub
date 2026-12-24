# Decisions

Each entry has: context, options considered, choice, cost, when to revisit.
An entry is added by the ticket that makes the decision real. The reasons are discussed between the owner and an AI agent; the agent writes them and the owner approves them. What stands under "in the owner's words" is the owner's own text, translated.

## Versions

**Context.** The app is built on two machines, in Docker and in CI. On 23 December 2026 npm's `latest` was already Prisma 8.0.1 and TypeScript 7.1.2, so an install without an exact version would not give the versions in the plan.

**Options considered.** Prisma 7.10 or Prisma 8.0. Exact versions, or tags and ranges that move by themselves (`latest`, `17-alpine`, `^7.10.1`).

**Choice.** Prisma 7.10.1, and an exact version for everything:

| Part | Version |
| --- | --- |
| Node | 24.22.2 (`.nvmrc`) |
| Angular / TypeScript | 22.3 / 6.0 |
| NestJS | 12.7 |
| Prisma | 7.10.1 |
| k3d | 5.9.0 |
| Keycloak image | `quay.io/keycloak/keycloak:26.8.4` |
| PostgreSQL image | `postgres:17.12-alpine` |
| Node image | `node:24.22.2-trixie-slim` |
| Gateway image | `caddy:2.11.9-alpine` |
| Mail catcher image | `axllent/mailpit:v1.35.1` |
| Web server image | `nginxinc/nginx-unprivileged:1.30.6-alpine` |
| Browser test image | `mcr.microsoft.com/playwright:v1.66.1-noble` |

**Why, in the owner's words** (translated from Arabic):
> I chose version 7 because version 8 is only a few days old and is not a fully supported version yet. We pin the version so that the project does not break without any change from us, because every update has its own cost.

"Version 7" is Prisma.

**Cost.** Fixes, security fixes included, do not arrive by themselves. Each upgrade is its own ticket.

**When to revisit.** In an upgrade ticket, never as a side effect of another ticket.

## Architecture

## Frontend

The reasons in this entry are written by the agent. The owner has not discussed them yet.

**Context.** A board, a few forms and an admin area, for signed-in users only. One developer with agents, and one week. The design is the owner's own prototype, in plain CSS.

**Options considered.** NgRx, or signals in services. Angular Material, or our own stylesheet. Angular's build-time translation, or Transloco. An API address in the build, or one origin for everything.

**Choice.** Angular 22.3 with standalone components and no zone.js.
- **Signals, no NgRx.** A store is a service with a few signals. The app has little shared state: the user, the settings, the lists for the filters. The list itself lives in the URL and on the server. NgRx would add actions, reducers and effects to each of these and solve no problem we have.
- **No component library.** The prototype already defines each control. Angular Material brings its own look, and we would spend the time on overriding it. Native `<dialog>`, `popover`, checkboxes and selects bring the keyboard behaviour with them.
- **Transloco.** The language is a user setting and changes at runtime. Angular's own i18n builds one app per language, so a change means loading another app.
- **No address in the build.** The gateway puts the app, `/api` and `/auth` on one origin. One image runs in every environment, and there is no CORS to configure.
- **The access token stays in memory.** A script that gets into the page could read local storage at any time later. After a reload, Keycloak's session cookie gives a new token without a question.
- **A strict Content-Security-Policy.** Only files from our origin run or load, and nothing inline. This is why the build does not put critical CSS into the page.

**Cost.** We test the accessibility of our own controls ourselves. Each full page load goes through Keycloak once, which adds a redirect. A sign-out in another tab is noticed only at the next token refresh, up to five minutes later. A token in memory can still be used by a script while the page is open; a backend that keeps the tokens would prevent this and needs a server-side session.

**When to revisit.** Signals: when several screens change the same data and must stay in step. No component library: when we need a date picker, a data table or a combobox with search. Token in the browser: when the app handles data that is more sensitive than feedback.

## Database

## Identity and access

**Context.** The brief asks for an open-source identity provider with password and social sign-in. The whole app needs a signed-in user, and the API must be able to check who is calling.

**Options considered.** Keycloak, Authentik, Zitadel, or login code of our own.

**Choice.** Keycloak 26.8.4, on the same origin as the app under `/auth`. Its realm is one file, `deploy/keycloak/realm-feedbackhub.json`, imported at the first start.
- `feedbackhub-web` is a public client: authorization code flow with PKCE (S256) only. The implicit and password grants are off.
- `feedbackhub-api` is a confidential client with no user sign-in. Its service account has one role, `manage-users`, for account deletion, and the client scope `kc-admin-api`: without it Keycloak's admin API refuses the token. `manage-users` also lets it set passwords and give the role `admin`, so its secret must be protected like an admin password.
- "Full scope allowed" is off for both clients. The token in the browser carries only `user` and `admin`, so it cannot change the account in Keycloak itself.
- An audience mapper puts `feedbackhub-api` in the access token, so the API can refuse tokens made for something else.
- New users must confirm their email. This includes users who come from GitHub: "Trust email" is off.
- Secrets are `${NAME}` placeholders in the realm file. Keycloak accepts a missing one without an error, so Compose refuses to start when one is empty.

**Why, in the owner's words** (translated from Arabic):
> Because it is more widely used, and all of its settings are kept in one file.

**Cost.** Keycloak is the largest container of the stack: a memory limit of 1 GB and up to two minutes for the first start. The realm file is read only when the realm does not exist yet: a later change needs a new database or the same change by hand in the console.

**When to revisit.** When the realm has to change on a server whose users must be kept.

## Configuration

## Deployment

## Testing
