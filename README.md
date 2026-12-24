# FeedbackHub

An internal product feedback board. People submit requests, vote and comment; admins set the status, pin and moderate.

Status: project setup. The sign-in service, the database, the API skeleton and the web app's shell run. The first runnable version is v0.1.

## Documents
- `DECISIONS.md`: what was chosen, the options, and why.
- `SCOPE.md`: what is built, what was cut, what comes next.
- `AI_COLLABORATION.md`: how AI tools were used, with real examples and failures.
- `CLAUDE.md`: the workflow every AI agent follows in this repo.
- `docs/plan/tickets.md`: frozen decisions, contracts and tickets.
- `docs/design/`: the owner's design prototype and how the app uses it.
- `docs/backlog/`: the first AI-generated backlog, kept as it was received.
- `docs/ai-log/`: one log per ticket: the prompt, what went wrong, what the owner changed.

## How to run
Needs Docker with Compose. For now this starts PostgreSQL, Keycloak, a mail catcher and the gateway.

```
cp .env.example .env
docker compose up -d --wait
```

The first start takes about two minutes: Keycloak creates its tables and imports `deploy/keycloak/realm-feedbackhub.json`.

| Address | What |
| --- | --- |
| `http://localhost:8090/auth/realms/feedbackhub/account/` | account page: sign in or register |
| `http://localhost:8090/auth/admin/` | Keycloak console, user `admin`, password `KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD` |
| `http://localhost:8025` | Mailpit: every email the stack sends |
| `localhost:5432` | PostgreSQL: databases `feedbackhub`, `feedbackhub_test` (tests) and `feedbackhub_shadow` (`prisma migrate dev`), user `feedbackhub`, password `APP_DB_PASSWORD` |

`http://localhost:8090/` and `/api` answer 502 until the web app and the API run.

- Sign in as `admin@feedbackhub.test` (password `SEED_ADMIN_PASSWORD`), `alice@feedbackhub.test` or `bob@feedbackhub.test` (password `SEED_USER_PASSWORD`).
- A new user first confirms the email from Mailpit, then chooses a password.
- The values in `.env.example` are public. They are for a machine where only you can reach the ports.
- Passwords, the list of databases, `PUBLIC_URL` and the realm file are read only when the database is empty. After changing them, or the GitHub keys: `docker compose down -v`, then start again. This deletes all local data.
- A database volume from before 24 December 2026 has no `feedbackhub_shadow`, which `prisma migrate dev` needs. Add it without losing data:

```
docker compose exec postgres psql -U postgres -c "CREATE DATABASE feedbackhub_shadow OWNER feedbackhub" -c "REVOKE CONNECT ON DATABASE feedbackhub_shadow FROM PUBLIC"
```

  Or start again with `docker compose down -v`, which deletes all local data.

### The API
Needs Node 24.22.2 (`.nvmrc`) and the stack above. In `apps/api`:

```
npm ci
npx prisma migrate deploy
npm run start:dev
```

- `http://localhost:8090/api/docs` shows the routes; `/api/health/live` and `/api/health/ready` show the state.
- `npm run seed` adds demo data: the three users, 22 requests, votes and comments. It never changes a row that is there, so it can run again.
- `npm run check` runs lint, type check and tests. The tests empty `feedbackhub_test` at every start. They refuse a database whose name does not end in `_test`.
- The settings are environment variables; `.env.example` lists them. The API stops at the start when one is missing or wrong, and names it.

### The web app
Needs Node 24.22.2 (`.nvmrc`) and the stack above. In `apps/web`:

```
npm ci --ignore-scripts
npm start
```

- Open `http://localhost:8090`, not port 4200: sign-in works only on the gateway's address.
- On Linux the gateway cannot reach a server that listens on `localhost` only. Use `npm start -- --host 0.0.0.0` there. This opens port 4200 to your network, so never do it on a server.
- `npm run check` runs lint, type check and tests.
- The app has no settings of its own: the API and Keycloak are on the same address, under `/api` and `/auth`.

## Commit convention
- Conventional Commits, for example `feat(api): add vote endpoint`.
- Every pull request is merged with a merge commit. Nothing is squashed, so the history is the real history.
- AI use is marked with a trailer on every commit:
  - `AI-Assisted: heavy`: an AI agent wrote most of the change. The owner reviewed and accepted it.
  - `AI-Assisted: light`: the owner wrote the change. AI helped with small edits or wording.
  - no trailer: no AI was used.
- To list the AI-heavy commits: `git log --grep="AI-Assisted: heavy"`.
