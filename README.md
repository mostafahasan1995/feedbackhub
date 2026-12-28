# FeedbackHub

An internal product feedback board. People submit requests, vote and comment; admins set the status, pin and moderate. In English and Arabic.

Built with Angular 22, NestJS 12, PostgreSQL 17 and Keycloak 26.8. One address serves everything: `/` is the web app, `/api` the API, `/auth` Keycloak.

## How to run
You need Git and Docker with Compose, nothing else. Tested with Docker 29.1 and Compose 2.40, on an amd64 processor. The ports 8090, 5432, 8025 and 1025 must be free.

```
git clone https://github.com/mostafahasan1995/feedbackhub.git
cd feedbackhub
```

Then three commands:

```
cp .env.example .env
docker compose --profile full up -d --build --wait
docker compose exec api node dist/seed/main.js
```

The second command takes about 5 minutes the first time, longer on a slow connection: it downloads and builds the images, and Keycloak sets itself up. It ends when everything is healthy. The third adds the demo data and prints `Demo data is in place: 22 requests.`

Open **http://localhost:8090** and sign in:

| User | Password | Role |
| --- | --- | --- |
| `alice@feedbackhub.test` | `local-only-user` | user |
| `bob@feedbackhub.test` | `local-only-user` | user |
| `admin@feedbackhub.test` | `local-only-admin` | admin: also sees "Triage" and "Admin", and "Recent" when the board does not open with the newest requests |

To stop: `docker compose --profile full down`. The data stays, and the second command starts it again. **To start again from zero**, run `docker compose --profile full down -v`, which deletes all local data, then the second and the third command.

### Look around
- **Register:** "Register" on the sign-in page. The email arrives in Mailpit, `http://localhost:8025`; no real email is sent. Open its link within 5 minutes, then choose a password of at least 12 characters.
- **Forgot the password:** "Forgot Password?" on the sign-in page sends a link in the same way.
- **As admin:** open a request to change its status or pin it. "Admin" holds the categories, the statuses, the rules of the board and the invitations.

| | |
| --- | --- |
| ![The sign-in page](docs/screenshots/sign-in.png) | ![The board](docs/screenshots/board.png) |
| ![The board in Arabic, dark](docs/screenshots/board-ar-dark.png) | ![A request, as an admin sees it](docs/screenshots/request-admin.png) |

| Address | What |
| --- | --- |
| `http://localhost:8090` | the app |
| `http://localhost:8090/api/docs` | the routes of the API |
| `http://localhost:8090/auth/realms/feedbackhub/account/` | your Keycloak account: sign in or register |
| `http://localhost:8090/auth/admin/` | Keycloak console: user `admin`, password `local-only-console`. Choose the realm `feedbackhub` under "Manage realms" |
| `http://localhost:8025` | Mailpit: every email that Keycloak and the app send. Keycloak's emails (confirm your address, new password) have the look of the board. The app's own email about a comment is text only |
| `localhost:5432` | PostgreSQL: user `feedbackhub`, password `local-only-app-db`, databases `feedbackhub`, `feedbackhub_test` (tests) and `feedbackhub_shadow` (`prisma migrate dev`) |

### Good to know
- All passwords come from `.env`. The values in `.env.example` are public: use them only on a machine where nobody else can reach the ports. The two passwords of the demo users need at least 12 characters, or Keycloak does not start.
- The passwords, `PUBLIC_URL`, the GitHub keys and the realm file are read only when the database is empty. After a change, start again from zero.
- The demo data has eight more colleagues. They only voted, and nobody can sign in as one of them.
- The third command can run again. It never changes a row that is there, so a changed title, status or name stays. It adds every demo row that is missing: a demo request, vote or comment that you have deleted comes back. Two things do not come back: a category or a status that an admin has deleted, with the demo requests that need it, and a user who has deleted the account.
- The 5th wrong password locks an account for 1 minute. Each further wrong one locks it a minute longer than the one before, up to 15 minutes. A wrong password during a lock is not counted and does not make the lock longer. During a lock the page says "Invalid username or password", also for the right one. Pressing the button again with an empty password box gets the same words, but is not counted.
- After a restart of PostgreSQL alone, the first sign-in can be refused as if the password were wrong. Try again, or run `docker compose restart keycloak`.

## Tests
Needs Node 24.22.2 (`.nvmrc`). Each block starts in the root of the repository.

| What | Where | Command | Needs |
| --- | --- | --- | --- |
| Lint, types and tests of the API | `apps/api` | `npm ci`, then `npm run check` | the running stack and `.env` |
| Lint, types and tests of the web app | `apps/web` | `npm ci --ignore-scripts`, then `npm run check` | nothing else |
| Browser tests | `e2e` | see below | the full stack with fresh demo data |

The API tests take about 3 minutes, the web check about 2 and the browser tests about 5. The API tests empty the database `feedbackhub_test` at every start and refuse one whose name does not end in `_test`. They do not touch your data.

### The browser tests

```
cd e2e
npm ci --ignore-scripts
npx playwright install chromium
npm run e2e
```

- They count the demo requests, so run them **before you change something in the app**. If you did, start again from zero first.
- On Windows leave out the `playwright install` line: the tests use Edge.
- On Linux the browser may need system packages: `npx playwright install --with-deps chromium`.
- One journey only: `npm run e2e -- journey-0`. The address of the stack is `PUBLIC_URL` in `.env`. Journeys 3 and 7 look for their emails in Mailpit, on `http://localhost:8025` or on `MAILPIT_URL`. On Kubernetes that is `MAILPIT_URL=http://localhost:8026`, after the `port-forward` below.

## Sign in with GitHub
The button is hidden until you set your own keys.

1. On GitHub: Settings, Developer settings, OAuth apps, "New OAuth App". The homepage URL is `http://localhost:8090`. The authorization callback URL is `http://localhost:8090/auth/realms/feedbackhub/broker/github/endpoint`.
2. Copy the client ID and a client secret from the page of that app into `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env`. If GitHub shows a "404" page after the button, look whether the two values are in each other's place.
3. Start again from zero (see "How to run"). This deletes all local data.
4. Choose GitHub on the sign-in page, then confirm the email in Mailpit like any new user.

The owner tried this by hand with his own keys on 27 December 2026, on a stack from zero, and it worked. No automated test covers it: it needs a real GitHub account.

## Develop
### A part of it on your own machine
Needs Node 24.22.2 and the stack from "How to run". The gateway on port 8090 sends each path to an address in `.env`. To use your own process instead of a container:

1. Set its line in `.env`: `API_UPSTREAM=host.docker.internal:3000` or `WEB_UPSTREAM=host.docker.internal:4200`.
2. Run `docker compose up -d --wait`, without `--profile full`.
3. Start the API or the web app as below. Until it runs, its path answers 502.

To go back, restore the line and run step 2 again. Without the full stack, step 2 starts only PostgreSQL, Keycloak, Mailpit and the gateway.

**Never do this on a server:** the API, and on Linux the web app, then listen on every network address of the machine.

### The API

```
cd apps/api
npm ci
npx prisma migrate deploy
npm run start:dev
```

- It listens on port 3000. If that is taken, change `PORT` and `API_UPSTREAM` in `.env`.
- `http://localhost:8090/api/health/live` and `/api/health/ready` show the state. Port 8090 shows your API only after the three steps above.
- `npm ci` reports 4 high findings. They are known, see [SCOPE.md](SCOPE.md#known-limits).
- `npm run seed` adds the demo data without the container.
- Emails go to `SMTP_HOST` and `SMTP_PORT`, plain SMTP without a password: Mailpit here. They leave a few seconds after the comment. One that fails is tried again after 1, 2, 4 and 8 minutes, and the log names it.
- Addresses and secrets are environment variables; `.env.example` lists them. The API stops at the start when one is missing or wrong, and names it.
- The rules of the board, for example who can register and how many requests a person may submit in 24 hours, are in the database. An admin changes them in the app under "Admin", and they count from the next request on.
- A database from before 24 December 2026 has no `feedbackhub_shadow`, which `prisma migrate dev` needs. Start again from zero.

### The web app

```
cd apps/web
npm ci --ignore-scripts
npm start
```

- Open `http://localhost:8090`, not port 4200: sign-in works only on the gateway's address.
- On Linux the gateway cannot reach a server that listens on `localhost` only. Use `npm start -- --host 0.0.0.0` there. This opens port 4200 to your network, so never do it on a server.
- The app has no settings of its own: the API and Keycloak are on the same address, under `/api` and `/auth`.

## Other ways to run it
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

The last command keeps running: end it with Ctrl+C when all pods are ready, after a few minutes. The pods `api` and `seed` fail a few times at first: they try again until the database is ready. Then open `http://localhost:8091` and sign in with the same users. The demo data is there.

- Emails: `kubectl port-forward --namespace feedbackhub service/mailpit 8026:8025` opens Mailpit on `http://localhost:8026`. Keycloak's emails have Keycloak's own plain look there, like the sign-in pages: only Compose mounts the folder with our themes.
- After a change in `secrets.env`, run `kubectl delete namespace feedbackhub` (it deletes the data), then apply again: Kubernetes does not replace a database pod that never became ready.
- `k3d cluster delete fh` removes everything.

### A released version
The current release is `v1.0.0`, the first was `v0.3.0`, and `git tag` lists them all. Each tag has its images in GitHub's registry. They are public: no sign-in is needed. A tag runs the app as it was at that tag, and its own README describes it. Check out the tag, set `VERSION` in `.env` to it, for example `VERSION=v1.0.0`, and run:

```
docker compose -f compose.yaml -f deploy/compose/compose.release.yaml --profile full up -d --wait
```

The services come back by themselves after a crash and after a restart of the machine, as long as Docker starts with it. One that you stop stays stopped. `migrate` runs once, with each `up`.

Another version: change `VERSION`, check out its tag and run the same command. The database moves forward only: an older version runs on the newer tables. The images are for amd64 processors only; on another one, for example an Apple M-series, build them as above.

## Known limits
- No automated test signs in with GitHub. It was tried by hand.
- There is no public demo.
- No screen reader was used. The browser tests run in Chromium.

The full list, and what was cut and why: [SCOPE.md](SCOPE.md).

## Commit convention
- Conventional Commits, for example `feat(api): add vote endpoint`.
- Every pull request is merged with a merge commit. Nothing is squashed, so the history is the real history.
- AI use is marked with a trailer on every commit:
  - `AI-Assisted: heavy`: an AI agent wrote most of the change. How the changes were reviewed is in `AI_COLLABORATION.md`.
  - `AI-Assisted: light`: the owner wrote the change. AI helped with small edits or wording.
  - no trailer: no AI was used.
- To list the AI-heavy commits: `git log --grep="AI-Assisted: heavy"`.

## Documents
- [DECISIONS.md](DECISIONS.md): what was chosen, the options, and why.
- [SCOPE.md](SCOPE.md): what is built, what was cut, what comes next.
- [AI_COLLABORATION.md](AI_COLLABORATION.md): how AI tools were used, with real examples and failures.
- [CLAUDE.md](CLAUDE.md): the workflow every AI agent follows in this repo.
- [docs/plan/tickets.md](docs/plan/tickets.md): frozen decisions, contracts and tickets.
- [docs/design/](docs/design): the owner's design prototype and how the app uses it.
- [docs/backlog/](docs/backlog): the first AI-generated backlog, kept as it was received.
- [docs/ai-log/](docs/ai-log): one log per ticket: the prompt, what went wrong, what the owner changed.
