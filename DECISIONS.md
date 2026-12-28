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

**Why Angular 22.** The brief asks for Angular and for a reason for the version. 22 is the current stable major version, out since June 2026, and 22.3 was its newest minor version when the work started. A new project that begins on an older major version starts with an upgrade to do. Everything this app relies on is there without extra packages: signals, standalone components and running without zone.js. The libraries we need, Transloco and keycloak-angular, support it. The price is that a new version is less known, also to AI models: agents have to read the installed documentation and may not write an API from memory ([CLAUDE.md](CLAUDE.md), "Rules").

**Cost.** Fixes, security fixes included, do not arrive by themselves. Each upgrade is its own ticket.

**When to revisit.** In an upgrade ticket, never as a side effect of another ticket.

## Architecture

**Context.** One developer, one week, one product. The features are closely linked: a vote belongs to a request, a comment to a request and a user, and a settings change affects all of them.

**Options considered.** A modular monolith, microservices, or one application without inner borders.

**Choice.** A modular monolith: one NestJS application and one database. It has six modules: identity, requests (with votes), comments, taxonomy, settings and notifications. A module uses another one only through what its `index.ts` exports. A lint rule refuses every other import, and a test checks the rule.

**Why.** The owner's point: a monolith, but a modular one with well separated parts. If one part gets too much load, it can be split off later. Further:
- The data is closely linked, and one database transaction keeps it consistent. With separate services, the same step needs messages and a way to undo half of the work.
- One developer and one week: one thing to build, test, deploy and debug.
- Nothing in the brief calls for separate scaling or for separate teams, the two usual reasons for microservices.

**Cost.** One crash stops everything, and a busy module cannot be scaled alone, only the whole API. The lint rule guards the code, not the tables: a query can still join tables of two modules, and a split would have to undo that.

**What is separate already, and what would come next.** The question was asked for each candidate, not once for the whole:

| Part | Today | Own service? |
| --- | --- | --- |
| Sign-in | Keycloak, its own service with its own database user | It is one already |
| Emails | A table that is written together with the comment, and a worker inside the API ("Emails" below) | The first to split. A slow or stopped mail server already does not touch a comment, which is the main gain of a service |
| Requests, votes, comments | One database, one transaction | No. "One vote per user" is a rule of the database, and each page of the list needs all three |
| Users | A small table that is filled at the first sign-in | No. Nearly every page shows a name, so each read would call another service |
| Settings, categories, statuses | Read by nearly every other module | No, for the same reason |

A split of the emails is not free today: the worker reads the comment, the request and the names straight from their tables. A service of its own would have to get all of this in a message.

**When to revisit.** When one part needs its own scaling or release rhythm, or a second team takes over a module.

## Frontend

The reasons in this entry were written by an agent. The owner read a summary of them and agreed on 26 December 2026.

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

**Context.** The data is relational: users, requests, votes, comments, categories and statuses. The list needs filters, two sorts, search and counts.

**Options considered.** A relational database (PostgreSQL) or a document database (MongoDB). Prisma, TypeORM or Drizzle as the way to reach it.

**Choice.** PostgreSQL 17 with Prisma 7.10.1. The schema has one file per module in `apps/api/prisma`, and every change is a migration in Git. `prisma migrate deploy` runs them from the same image as the API.

**Why.** The owner's point: the two are widely used together and integrate well. Further:
- The database itself enforces the rules, for example one vote per user. A check in the code alone fails when two requests arrive at the same moment.
- A document database fits data that is read as one piece. Here a vote joins a user and a request, a category is shared by many requests, and an admin may rename it. In documents, this means copies that have to be kept the same, or joins by hand.
- Trigram search is built into PostgreSQL (`pg_trgm`), so search needs no second system.
- Prisma generates the TypeScript types from the schema: a renamed column is a compile error.
- Prisma writes each change as an SQL file that can be read and reviewed.

The rules in the database:
- One vote per user is the primary key of `votes`. A partial unique index allows only one default status. Lengths and ranges are check constraints.
- Deleting a user removes their votes and keeps their requests and comments without an author (`SET NULL`). Deleting a request removes its votes and comments (`CASCADE`). A category or status that is in use cannot be deleted (`RESTRICT`).
- Counts are computed on read. A stored counter would be faster, and wrong after the first missed update.

The search in Arabic (added on 28 December 2026 for [T-36](docs/ai-log/T-36.md); the reasons were written by an agent):
- People often leave out the hamza, the vowel signs and the tatweel, or type ه for ة and ي for ى. So the search compares both sides after the same rule: the stored text, and the words that somebody types. A rule on one side only would lose the texts that are written like the words.
- The rule is one function in the database, `search_text`. A copy in the API could get out of step with the index.
- The index is on the results of this function. That works only because the function is immutable: the same text gives the same result at any time, on any setting. If the rule ever changes, the index has to be built again in the same migration.
- The other option was a second column that the database fills by itself. It would hold every text twice, and Prisma would have to know a column that nobody may write.
- Prisma cannot describe such an index, so it is only in the migration. Checked: `prisma migrate dev` and `prisma migrate diff` find no difference and leave it alone.
- The stored text and the answers stay as they were written. The similar requests compare the titles as before, with an index of their own.
- The cost: a word of one or two letters cannot use the index, as before, and comparing an Arabic text is slower with the rule than without. A text of only ASCII signs is left out of the rule, so it is as fast as it was. An English text with one other sign, for example ’ or é, is not left out, and pays the same price.

The daily limit counts the user's requests that still exist, so deleting one frees a place. The limit protects the board from being flooded, and a deleted request does not flood it. Counting deleted ones too would need a record of them.

**Cost.** Some queries and constraints need hand-written SQL. `prisma migrate dev` needs an empty shadow database to compare with. We gave it its own, `feedbackhub_shadow`: the other way is the right to create databases, which the running app never needs. The Prisma CLI is in the API image, because the image runs the migrations: together with what it installs, it is the largest part of the image.

**When to revisit.** When more queries are written by hand than through Prisma.

## Ids in the address

**Context.** The address of a request holds its id, for example `/requests/<id>`. Everybody can see it and change it.

**Options considered.** A number that counts up, a random id (UUID), or the title.

**Choice.** A random UUID, made by the database.

**Why.**
- The id is a name, not a secret. What somebody may do is decided by the server for each call: text that is not an id, or an unknown one, gets 404; changing somebody else's request gets 403. A test has a row for every route and role.
- A number shows how many requests there are and lets anybody walk through them.
- A title changes, is not unique, and can be in Arabic.

**Cost.** The address is long and says nothing about its content.

**When to revisit.** When people share many links outside the app: then a short title beside the id, which the server ignores.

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
- The fifth wrong password locks the account for 1 minute. Each further wrong one locks it a minute longer than the one before: the 6th for 2 minutes, the 10th for 6, from the 19th on for 15, never longer. Every lock ends by itself. The count goes back to zero with a right password, or 12 hours after the last wrong one. During a lock nothing is counted, and a submit with an empty password box is never counted. Keycloak's default adds a second lock: two wrong passwords within one second lock the account for a minute, because no person types that fast.
- A password has at least 12 characters and is not the username or the email. There is no rule about digits or signs.
- "Forgot password" sends a link by email, valid for 5 minutes. The answer on the page is the same for an unknown address.

**Why** (a wording that the agent offered and the owner chose):
> Because it is more widely used, and all of its settings are kept in one file.

**Why these numbers.** The numbers and the reasons are an agent's proposal. The owner asked for the protection and approved the first numbers on 26 December 2026. On 27 December, after his own test, he asked for a shorter first lock that grows. He tried these numbers by hand the same evening and approved them ([T-35](docs/ai-log/T-35.md)).
- Five: a person who mistypes gets four more tries.
- A short first lock: a person who mistyped five times waits one minute and tries again.
- A lock that grows with every wrong password, not in steps of five: who goes on guessing waits longer each time. Worked out from the measured locks: one account allows 15 wrong passwords in the first hour, 2 more than with the numbers of 26 December, and about 100 a day, as before. In steps of five, the same first minute would allow 26 in the first hour. All of this finds only the very common passwords.
- Minutes and not "until an admin helps": a lock that stays would let anybody close every account of the board, and make work for the admin each time.
- Length and not signs: every further character makes guessing harder many times over, while "one digit and one sign" mostly gives `Password1!`. A few words in a row are long and can be remembered.

**Cost.** Keycloak is the largest container of the stack: a memory limit of 1 GB and up to two minutes for the first start. The realm file is read only when the realm does not exist yet: a later change needs a new database or the same change by hand in the console.

A lock works for an attacker too: who knows an email address can keep that person from signing in as long as they go on: for a minute at first, then longer with every further wrong password, and in the end one wrong password every 15 minutes keeps the account closed. There is a way out: a new password by email ends the lock at once when the link is opened in the browser that asked for it. Opened in another browser or on another device, the link changes the password too, but the lock runs to its end. Who is signed in already stays signed in. The page answers "Invalid username or password" during a lock, also for the right password, so that nobody learns whether there is one; an honest person does not learn it either. The lock counts per account: one wrong password tried on many accounts is not noticed. All this is for the realm of the board; the admin console of Keycloak has its own realm and its defaults.

**When to revisit.** When the realm has to change on a server whose users must be kept. When somebody uses the lock against others: then a limit on the requests of one address at the proxy in front ([SCOPE.md](SCOPE.md), "Trimmed on purpose").

## Configuration

**Context.** Three kinds of values change at different times and by different people: addresses and secrets per machine, rules set by an admin, and preferences of one user.

**Options considered.** Everything in environment variables, everything in the database, or each kind in its own place. For the web app: one request at the start, or one request per topic.

**Choice.** Each kind in its own place.
- Infrastructure is in environment variables. They are checked at the start: the API stops and names the wrong key.
- App settings and user preferences are in one typed registry, `apps/api/src/modules/settings/registry.ts`: key, default, validator, who may override it, and whether the web app may see it.
- The server resolves the values, and the web app gets the result from one `GET /api/bootstrap`, with the user, the feature flags and the lists. What the page does not need, for example the registration policy, is never sent.
- A value is looked up in three steps: the default in the code, then the app's row in `app_settings`, then the user's row in `user_settings`. The last one that is there counts. A key that only an admin may set has no third step.
- Both tables hold only what somebody has changed. "Reset" deletes the user's row; it does not copy the default into it.
- The API reads the settings from the database on every request that needs one, and keeps nothing in memory.

**Why.**
- A wrong address or a missing secret is found at the start, not by the first user.
- One registry means that a new setting is one line, and nobody has to search for its default or its rules.
- Resolution in one place: the web app cannot disagree with the API about which value wins.
- Rows only for changes: when an admin changes a default, it reaches everybody who has not chosen, also people who have used the app for a year. With a full copy per user it would reach new users only, and nobody could tell a choice from a copy.
- No cache: with two copies of the API, the one that did not handle the admin's change would go on with the old limit or let in people who are refused now. A test runs two copies against one database.

**What is cached, and what was measured.** Script, style and font files are kept by the browser for a year, because their names change with their content. An unchanged answer of the API is a "304 Not Modified". The API keeps Keycloak's signing keys. On the owner's PC on 26 December 2026, with the demo data, the API's own log had 1,531 calls: half took under 6 ms, 95% under 29 ms. So there was nothing for a further cache to win. Nothing was measured with more data than that.

**Cost.** The answer of `/api/bootstrap` grows with every client setting. A setting changed on another device is seen after a reload. `/api/bootstrap` makes two small queries for the settings, and one more for each default filter that the app or the user has set, to see that it is still in use: six at most. A submit and a first sign-in make one or two; the tables have at most some ten rows for the app and for each user. PostgreSQL does not check the values, because they are JSON: the registry checks them when they are written and again when they are read, and skips one that is not valid any more.

**When to revisit.** The one request: when the start becomes slow because of it, or a setting must reach open pages at once. No cache: when these queries show up in the measured load. Then a short cache with a message from PostgreSQL (`LISTEN`/`NOTIFY`) to every copy, not one per process.

## Emails

The reasons in this entry were written by an agent. The owner agreed to the package on 24 December 2026, and to the rest on 26 December after reading a summary.

**Context.** A new comment on somebody's request sends them an email, if they want it. The mail server can be slow or away, the API can stop at any moment, and two copies of it can run.

**Options considered.** Send inside the request, a queue service (for example Redis with BullMQ), or a table that holds what has to be sent (a "transactional outbox"). For SMTP: `nodemailer` 11 or 10, or `@nestjs/mail`.

**Choice.** The table `outbox`, and a worker inside the API.
- The row is written in the transaction that makes the comment visible: at the post, or at the approval. Its key is the comment, so there can never be two rows for one comment.
- The worker looks every 5 seconds and takes one row with `FOR UPDATE SKIP LOCKED`. It counts the try and moves the next one into the future before it sends. After that no lock is held, and no other worker sees the row as due.
- Five tries, with 1, 2, 4 and 8 minutes between them.
- `nodemailer` 11.1.0, plain text only. Nothing that a user wrote can become HTML.

**Why.**
- Sending inside the request makes the comment as slow as the mail server, and a failure in between leaves a comment without an email or an email about a comment that was never saved.
- PostgreSQL is there already. A queue service is one more thing to run, and it cannot be part of the database's transaction, so the table would be needed anyway.
- `nodemailer` has no dependencies and brings its own types, and only its latest major version gets security fixes. `@nestjs/mail` reached 1.0 three weeks ago.

**Cost.** An email goes out **at least once**: when the API dies between the sending and the note about it, the next try sends it again, with the same `Message-ID`. After five tries it is given up and only the log says so. The address is the one from the first sign-in: a later change in Keycloak does not reach it. SMTP has no password here and encryption is not required, which is fine for Mailpit and for nothing else.

**When to revisit.** A real mail server: then TLS and a password come first. A queue service: when there are many kinds of jobs, or so many that a look every 5 seconds is too slow.

## Deleting an account

The reasons in this entry were written by an agent. The owner read a summary of them and agreed on 26 December 2026.

**Context.** The account lives in Keycloak, the data in our database. No transaction covers both. A token that was given out before the deletion stays valid for some minutes.

**Options considered.** Only our data, or the Keycloak account too. The requests and comments: delete them, or keep them without a name. The order: Keycloak first, or our database first.

**Choice.** Both are deleted, in one step. Our rows go inside a transaction, Keycloak is asked at its end, and only its yes commits it. Votes, settings, the used invitation and waiting emails go with the user. An invitation that is still open for the address goes too, when the token says that the address is confirmed. Requests and comments stay, as "Deleted user". Only the id stays in `deleted_users`. An admin cannot delete their own account in the app.

**Why.**
- Other people have voted on and answered these texts. Removing them would take away part of what others wrote.
- When Keycloak does not answer, nothing has happened and the person can try again. The other order could leave data without an account that can reach it.
- Without the list of deleted ids, the next request with the old token would look like a first sign-in and create the user again.
- An open invitation holds the address of a person who has left. The app reads the address from the token of this call. Without the confirmation, somebody could register with the address of another person and delete that person's invitation (added on 28 December 2026 for [T-36](docs/ai-log/T-36.md)).

**Cost.** The transaction is open during the calls to Keycloak, five seconds at most. When Keycloak has said yes and the commit then fails, the sign-in is gone and the data is still there. The person can delete it again as long as their token lives; after that somebody has to do it by hand. A name inside a text stays: the app cannot know it.

**When to revisit.** When a law or a customer asks for the texts to go too, or when there are more systems than two to clean.

## Deployment

The reasons in this entry were written by an agent. The owner read a summary of them and agreed on 26 December 2026.

**Context.** The brief asks for containers and for Kubernetes manifests. The product has to start on a reviewer's machine with one command, run as a demo on one small server, and show that it can run on Kubernetes. One person operates it.

**Options considered.** For the demo server: Compose, or a small Kubernetes. For the manifests: Kustomize, Helm, or plain files. For a local cluster: k3d, kind or minikube. For the images: build on the server, build per environment, or build once. For migrations: when the API starts, an init container, or a Job.

**Choice.**
- **Compose for a developer's machine and the demo server.** One file; the profile `full` adds the app to the services it needs.
- **Images are built once per version tag**, in CI. All browser journeys on Compose, and journey 0 on Kubernetes, run on exactly these images, and only then do they get the version as their tag. The same image runs everywhere, because the web build contains no address and the API reads its environment.
- **Kustomize, with one base and one overlay.** An overlay holds what differs: the address, the image tags, the secrets.
- **k3d 5.9.0** for the proof. CI creates a cluster, applies the manifests, signs in with a browser, deletes the API's pod, and signs in again.
- **Migrations run before the API**: a one-off service in Compose, an init container in Kubernetes, both from the API's image.
- **Secrets never go into Git.** Compose reads `.env`. The overlay makes a Secret from `secrets.env`. Both files are untracked and have an example with values for a local machine only.
- **No container of ours runs as root.** In Kubernetes the namespace refuses one that would.

**Why.**
- Kubernetes solves problems that one server with one person does not have: many machines, rolling updates, scaling. Here it would only cost memory.
- A server that builds needs the source, the tools and spare memory, and what it builds was never tested.
- Helm is made for a package that others install with many options. We have one application and few differences; Kustomize is part of `kubectl` and its files stay plain Kubernetes.
- k3d starts in under a minute and brings an ingress controller and a load balancer, so a plain Ingress is enough. kind needs that installed. minikube does more than we use.
- An init container keeps a new version from serving before its tables exist. A separate Job would need something that makes the API wait for it. Prisma takes a lock, so two API pods may start together.
- The API's liveness probe does not look at the database. If it did, a short database fault would restart every API pod. The readiness probe does look, and only takes the pod out of the traffic.

**Cost.** Two descriptions of the same stack, Compose and the manifests, which can drift apart. Compose runs all the journeys, Kubernetes only journey 0, so a difference that only a later journey meets would stay hidden. One instance of everything: an update has a short gap, and a failed machine stops the service. The images tested before a release stay in the registry under `sha-<commit>`. A Kubernetes Secret is encoded, not encrypted: who may read it in the cluster sees the values.

PostgreSQL in the cluster is for the demo only: one pod, one volume, no backup. In production we would use a managed database, with backups and failover, and delete `postgres.yaml`; the Secret would come from a secret store.

**When to revisit.** Compose on the server: when one machine is not enough, or an update may have no gap. Kustomize: when others install the product with their own options. The init container: when a migration takes longer than a start may take.

## Testing

The reasons in this entry were written by an agent. The owner read a summary of them and agreed on 26 December 2026.

**Context.** One week, one developer with agents that write most of the code. A test has to say whether the product works, not whether the code looks like the last version of itself. The riskiest parts are sign-in, who may do what, and rules that two requests can break at the same moment.

**Options considered.** Many unit tests with made-up neighbours, many browser tests, or most tests at the border of each part. For the database: a mock, SQLite in memory, or a real PostgreSQL.

**Choice.** Three layers, and the middle one is the largest.

| Layer | What it covers | How long, when |
| --- | --- | --- |
| Unit tests (Vitest) | logic with many cases: environment, settings registry, theme, avatar, messages | seconds, every push |
| The API over HTTP on a real PostgreSQL, the web app with its real configuration in jsdom | tokens signed by a test key, a table of every route and role, the database's own rules, races, the states of a page | under a minute in CI, up to three on another machine; every push |
| Browser journeys (Playwright) on the full stack | the real Keycloak, the built images, the gateway, keyboard, axe in both themes | minutes, on `main` and version tags |

**Why.**
- A mock of the database cannot show that a unique index stops the second vote. PostgreSQL can.
- The tokens are really signed and really checked. A test that switches the check off proves nothing about it.
- The browser finds what no other layer sees. In T-05 a deep link was lost after the sign-in while every other test was green. In T-07 axe found a button whose name did not hold its visible text.
- A browser journey is slow, and it says that something is wrong but not where. So there are 41 browser tests beside about a thousand smaller ones.
- No retries. A test that passes at the second try hides a race.

**Cost.** The API tests need a running PostgreSQL. A fault that only the browser can find shows up after the merge to `main`, not before it: whoever changes sign-in, gateway or images runs the journeys by hand first. axe finds only a part of all accessibility faults, so each screen is also used with the keyboard. The journeys run in Chromium only, and in Edge on Windows.

**When to revisit.** When a fault reaches `main` that a journey on the pull request would have stopped, or when the journeys take longer than ten minutes.
