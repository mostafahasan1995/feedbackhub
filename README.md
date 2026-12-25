# FeedbackHub

An internal product feedback board. People submit requests, vote and comment; admins set the status, pin and moderate.

Status: the board works. People find, submit, edit and delete requests, vote and comment, see similar requests while they write, and set their name, theme and defaults. An admin sets the status, pins, moderates, and changes the categories, the statuses and the rules of the board. Comments can wait for approval, registration can be by invitation, a new comment sends an email, people can delete their account, and everything is there in English and Arabic.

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
Needs Docker with Compose, nothing else.

```
cp .env.example .env
docker compose --profile full up -d --build --wait
docker compose exec api node dist/seed/main.js
```

Then open `http://localhost:8090` and sign in as `alice@feedbackhub.test`, password `local-only-user`. The third command adds demo data: 22 requests with votes and comments. It never changes a row that is there, so it can run again. It leaves out the requests whose category or status an admin has deleted.

The first start takes some minutes: Docker builds both images, and Keycloak creates its tables and imports `deploy/keycloak/realm-feedbackhub.json`.

| Address | What |
| --- | --- |
| `http://localhost:8090` | the app; `/api/docs` shows the routes of the API |
| `http://localhost:8090/auth/realms/feedbackhub/account/` | account page: sign in or register |
| `http://localhost:8090/auth/admin/` | Keycloak console, user `admin`, password `KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD` |
| `http://localhost:8025` | Mailpit: every email the stack sends, from Keycloak and from the app. None leaves the machine |
| `localhost:5432` | PostgreSQL: databases `feedbackhub`, `feedbackhub_test` (tests) and `feedbackhub_shadow` (`prisma migrate dev`), user `feedbackhub`, password `APP_DB_PASSWORD` |

- Sign in as `admin@feedbackhub.test` (password `SEED_ADMIN_PASSWORD`), `alice@feedbackhub.test` or `bob@feedbackhub.test` (password `SEED_USER_PASSWORD`).
- A new user first confirms the email from Mailpit, then chooses a password.
- The values in `.env.example` are public. They are for a machine where only you can reach the ports.
- Passwords, the list of databases, `PUBLIC_URL` and the realm file are read only when the database is empty. After changing them, or the GitHub keys: `docker compose --profile full down -v`, then start again. This deletes all local data.
- A database volume from before 24 December 2026 has no `feedbackhub_shadow`, which `prisma migrate dev` needs. Add it without losing data:

```
docker compose exec postgres psql -U postgres -c "CREATE DATABASE feedbackhub_shadow OWNER feedbackhub" -c "REVOKE CONNECT ON DATABASE feedbackhub_shadow FROM PUBLIC"
```

  Or start again with `docker compose --profile full down -v`, which deletes all local data.
- After a restart of PostgreSQL alone, the first sign-in can be refused as if the password were wrong. Try again, or avoid it with `docker compose restart keycloak`.

### A released version
Each version tag has its images in GitHub's registry. To run them instead of building, check out that tag, set `VERSION` in `.env` to it, for example `VERSION=v0.1.0`, and add the release file:

```
docker compose -f compose.yaml -f deploy/compose/compose.release.yaml --profile full up -d --wait
```

Another version: change `VERSION`, check out its tag and run the same command. The database moves forward only: an older version runs on the newer tables. The images are for amd64 processors only; on another one, for example an Apple M-series, build them as above.

### On Kubernetes
Needs Docker, `kubectl` and k3d 5.9.0, and about 3 GB of free memory. Stop the Compose stack first (`docker compose --profile full down`). In the root of the repository (skip the first line if you have a `.env`):

```
cp .env.example .env
docker compose --profile full build
cp deploy/k8s/overlays/local/secrets.env.example deploy/k8s/overlays/local/secrets.env
k3d cluster create fh --port "127.0.0.1:8091:80@loadbalancer"
k3d image import --cluster fh feedbackhub-api:local feedbackhub-web:local
kubectl apply -k deploy/k8s/overlays/local
kubectl get pods --namespace feedbackhub --watch
```

Open `http://localhost:8091` when all pods are ready, after a few minutes. The demo data is there. The pods `api` and `seed` fail a few times at first: they try again until the database is ready. `k3d cluster delete fh` removes everything. After a change in `secrets.env`, run `kubectl delete namespace feedbackhub` (it deletes the data), then apply again: Kubernetes does not replace a database pod that never became ready.

A new user confirms the email in Mailpit, which has no address of its own here. `kubectl port-forward --namespace feedbackhub service/mailpit 8026:8025` opens it on `http://localhost:8026`.

### A part of it on your own machine
Without `--profile full`, only PostgreSQL, Keycloak, Mailpit and the gateway start, and `/` and `/api` answer 502. The gateway asks the addresses `WEB_UPSTREAM` and `API_UPSTREAM` in `.env`. To run the web app or the API yourself, set its line to `host.docker.internal:4200` or `host.docker.internal:3000`, then run `docker compose up -d --wait` again.

### The browser tests
Needs Node 24.22.2 (`.nvmrc`) and the full stack with the demo data. In `e2e`:

```
npm ci --ignore-scripts
npx playwright install chromium
npm run e2e
```

- On Windows leave out the second line: the tests use Edge.
- On Linux the browser may need system packages: `npx playwright install --with-deps chromium`.
- One journey only: `npm run e2e -- journey-0`. The address of the stack is `PUBLIC_URL` in `.env`. Journey 3 looks for its email in Mailpit, on `http://localhost:8025` or on `MAILPIT_URL`.

### The API
Needs Node 24.22.2 (`.nvmrc`) and the stack above. In `apps/api`:

```
npm ci
npx prisma migrate deploy
npm run start:dev
```

- `http://localhost:8090/api/docs` shows the routes; `/api/health/live` and `/api/health/ready` show the state.
- `npm run seed` adds demo data: the three users, 22 requests, votes and comments. It never changes a row that is there, so it can run again. It leaves out the requests whose category or status an admin has deleted.
- `npm run check` runs lint, type check and tests. The tests empty `feedbackhub_test` at every start. They refuse a database whose name does not end in `_test`.
- Emails go to `SMTP_HOST` and `SMTP_PORT`, plain SMTP without a password: Mailpit here. They leave a few seconds after the comment. One that fails is tried again after 1, 2, 4 and 8 minutes, and the log names it.
- Addresses and secrets are environment variables; `.env.example` lists them. The API stops at the start when one is missing or wrong, and names it.
- The rules of the board, for example who can register and how many requests a person may submit in 24 hours, are in the database. An admin changes them in the app under "Admin", and they count from the next request on.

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
  - `AI-Assisted: heavy`: an AI agent wrote most of the change. How the changes were reviewed is in `AI_COLLABORATION.md`.
  - `AI-Assisted: light`: the owner wrote the change. AI helped with small edits or wording.
  - no trailer: no AI was used.
- To list the AI-heavy commits: `git log --grep="AI-Assisted: heavy"`.
