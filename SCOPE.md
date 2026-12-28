# Scope

What is in the product, what is not, and why. Tickets (`T-NN`) are in [docs/plan/tickets.md](docs/plan/tickets.md), their logs in [docs/ai-log](docs/ai-log). The rule was: cut scope, never quality.

## Built

Every journey and every setting of the brief works, and each one was used in a real browser before it was merged.

| Part of the brief | What is there | Log |
| --- | --- | --- |
| Sign-in | Email and password, sign-up with a confirmed address, a new password by email, a lock after five wrong passwords, GitHub as the social provider (its button appears when you set your own keys) | [T-02](docs/ai-log/T-02.md), [T-05](docs/ai-log/T-05.md), [T-33](docs/ai-log/T-33.md) |
| Sign-in pages and emails | Keycloak's own pages in our colours and with our logo, light and dark. The sign-in pages: only styles, no template of ours. Keycloak's emails: one template of ours, a frame in the same colours around Keycloak's own texts. The app's own email about a comment is text only | [T-29](docs/ai-log/T-29.md), [T-34](docs/ai-log/T-34.md) |
| Request list | Sorts, filters by status and category, search, pages; the address holds the whole view | [T-11](docs/ai-log/T-11.md) |
| Requests | Submit, open, edit, delete; "My requests"; similar requests while writing | [T-12](docs/ai-log/T-12.md), [T-20](docs/ai-log/T-20.md) |
| Votes and comments | One vote per person, held by the database; add, edit and delete comments | [T-13](docs/ai-log/T-13.md), [T-14](docs/ai-log/T-14.md) |
| Admin | Status, pin, delete a request or a comment, app settings; categories and statuses, each with an English and an optional Arabic name | [T-15](docs/ai-log/T-15.md), [T-17](docs/ai-log/T-17.md), [T-19](docs/ai-log/T-19.md), [T-31](docs/ai-log/T-31.md) |
| User settings | Name with initials, theme, language (English and Arabic), list defaults, email on a comment, account deletion | [T-18](docs/ai-log/T-18.md), [T-21](docs/ai-log/T-21.md), [T-23](docs/ai-log/T-23.md), [T-24](docs/ai-log/T-24.md) |
| Admin settings | Registration open, by invitation or by email domain; comment approval; submissions per day; the feature flag "Duplicate suggestions" | [T-17](docs/ai-log/T-17.md), [T-20](docs/ai-log/T-20.md), [T-22](docs/ai-log/T-22.md), [T-25](docs/ai-log/T-25.md) |
| Running it | One Compose command with demo data, Kubernetes manifests that CI proves on a k3d cluster, a release workflow, an OpenAPI file | [T-07](docs/ai-log/T-07.md), [T-08](docs/ai-log/T-08.md), [T-16](docs/ai-log/T-16.md) |

What was checked at the end, with the output: [T-26](docs/ai-log/T-26.md).

## Cut, and why

- **Microservices.** The brief prefers services but accepts a reasoned monolith. This is one application with separated modules, and a module that gets too much load can be taken out later. The reasons are in [DECISIONS.md](DECISIONS.md), "Architecture".
- **A public demo (T-09).** It was planned as a bonus that nothing waits for, and is not done. The release file for a server is there ([T-08](docs/ai-log/T-08.md)).

## Trimmed on purpose

Known, and left out because a board of this size does not need them yet:
- **Sign-out in all tabs at once.** Another tab notices at its next token refresh, up to five minutes later.
- **Two people editing the same thing.** The last save wins. An edit sends only the fields that changed. Approving a comment is the exception: a text that changed meanwhile is not approved.
- **Tuning for large data.** Pages use an offset, counts are computed on read, and the comments of a request have no pages. Nothing was measured with more than the demo data.
- **A banner when the settings cannot be loaded.** The page shows its error state with "Try again".
- **A generated API client.** The generator needs TypeScript 5 and Angular 22 needs 6 ([T-00](docs/ai-log/T-00.md)). The types are written by hand.
- **Notifications other than the email about a comment.** The brief asks for email preferences, and this is built. Nobody is told when a status changes, or when an admin approves or deletes a comment. It would be built in two steps: emails through the same outbox, then a list in the app that is fed by Server-Sent Events.
- **A cache in the API.** It is left out on purpose; the reason and the measured times are in [DECISIONS.md](DECISIONS.md), "Configuration".
- **Metrics and tracing.** There are JSON logs with a request id, and health routes.
- **Avatar upload.** The brief allows initials.
- **A role editor.** Roles are given in Keycloak's console.
- **A limit on the requests of one address.** The lock counts wrong passwords per account. A limit per address belongs to the proxy in front, where TLS ends: it is the first to see the address of the caller. The gateway is not the place: its image, `caddy:2.11.9-alpine`, has no module that limits requests, it takes the address of whoever connects to it, which behind a proxy is the proxy, and on Kubernetes an Ingress stands in its place. The API is not the place either: `/auth` goes from the gateway straight to Keycloak, so a limit there would not cover the sign-in and the registration page ([T-35](docs/ai-log/T-35.md)).

## Designed, not built

The [prototype](docs/design/prototype.html) shows more than the brief asks. These parts have no ticket:
- The Roadmap page and its switch.
- The sorts "Most discussed" and "Recently updated", the filter "My votes", and the counts beside filters and links.
- The list of new requests on the Triage page. The board shows the newest first, by its default or through "Recent".
- Undo after a delete or a status change. A delete asks first.
- Drafts kept in the browser, and "Keep as draft".
- "Upvote" inside the box of similar requests, and the box "Similar requests" on a request.
- The emails "Status changes" and "Weekly summary".
- German and French.
- The Google button, and the animated left half of the sign-in page.
- The avatar colour picker. The colour comes from the user id.
- An admin changing the category of a request.
- The key `n` for a new request.

## Known limits

- **No automated test signs in with GitHub.** It needs a real GitHub account. The owner tried it by hand with his own keys on 27 December 2026, on a stack from zero: GitHub's page, back to Keycloak, the email confirmed in Mailpit, signed in to the board. It worked ([T-35](docs/ai-log/T-35.md), "Noticed, not fixed"). The redirect to GitHub and its return address were also checked with made-up keys ([T-02](docs/ai-log/T-02.md)).
- **A lock can be used against somebody.** Who knows an email address can type five wrong passwords and keep that person from signing in for 1 minute, and with every further wrong password for a minute longer, up to 15. The way out is "Forgot password", with the link opened in the same browser. Who is signed in stays signed in. The page does not say that there is a lock ([T-33](docs/ai-log/T-33.md), [T-35](docs/ai-log/T-35.md)).
- **The registration form tells that an address is taken.** "Forgot password" does not.
- **The lock and the password rules are for the board's users only.** Keycloak's own console, `/auth/admin`, keeps its defaults: it must not be reachable from outside.
- **After a restart of PostgreSQL alone, the first sign-in fails** ([issue #36](https://github.com/mostafahasan1995/feedbackhub/issues/36)). Tried with the images of `compose.yaml`: it failed after 5 of 5 restarts, while Keycloak said it was ready, and worked again after one to three attempts. Keycloak uses database connections that are already closed, and shows the sign-in form again as if the password were wrong. Restarting Keycloak after the database avoids it ([T-26](docs/ai-log/T-26.md)).
- **`npm audit --omit=dev` reports four high findings in the API**, all below Prisma's command line, none reachable by a request:
  - `effect` 3.20.0 is loaded by `prisma migrate deploy`, which runs once before the API starts. The running API and the seed do not load it. The affected function, `Schema.TemplateLiteral`, is not used by Prisma's configuration package.
  - `mysql2` 3.24.4 is loaded only by `prisma studio` on a MySQL address. We use neither.
  - No Prisma 7 has a fix. The other option, forcing newer versions of the two (`overrides`), was tried: the audit is clean and the migrations run. It was not taken, because it puts a combination that Prisma has not tested into the tool that changes the database.
  - When to revisit: the move to Prisma 8, as its own ticket. The evidence is in [T-26](docs/ai-log/T-26.md).
- **Emails go out at least once**, to the address of the first sign-in. SMTP has no password and no encryption here ([T-23](docs/ai-log/T-23.md)). Mailpit has no sign-in: who can open it can set a new password for every account. Compose opens its port only to the same machine.
- **There is no limit on the number of comments of one person.** The limit per day counts requests only. An admin can delete comments, and can switch on that each comment waits for approval ([T-22](docs/ai-log/T-22.md)).
- **Account deletion covers two systems.** If the database fails right after Keycloak has said yes, the data is still there. Pressing the button again repairs it while the session lives ([T-21](docs/ai-log/T-21.md)).
- **In Arabic, the reasons that come from the API are English:** the reason on the refusal page and some messages under a field. The fonts were not seen on real Windows, Apple or Android devices ([T-24](docs/ai-log/T-24.md)).
- **An Arabic name may be the same word as the English name of another row in its list.** If that other row has no Arabic name, the Arabic page shows the word twice. Each name is compared only with the names of the same language ([T-31](docs/ai-log/T-31.md)).
- **No screen reader was used.** axe, the keyboard and the contrast of the focus were checked.
- **The browser journeys run in Chromium.** Some single points were also tried in Firefox and WebKit.
- **On Kubernetes the sign-in pages and Keycloak's emails have Keycloak's own look.** The folder with our themes is mounted only by Compose. Keycloak finds no theme with that name there, uses its own, and writes an error line into its log for each page and each email ([T-29](docs/ai-log/T-29.md), [T-34](docs/ai-log/T-34.md)).
- **Keycloak's emails were looked at in a browser, not in a mail program,** and have light colours only, also for a reader with a dark mail program ([T-34](docs/ai-log/T-34.md)).
- **The sign-in pages are in English only,** also for a person who uses the board in Arabic.
- **On Kubernetes only the sign-in journey runs**, with one instance of each part, and PostgreSQL there is for a demo.
- **The images are for amd64.**

## Assumptions and how unclear points were read

- **"Everyone can browse"** means every signed-in person. There is no public page.
- **"Restricted to email domains" and "invite-only"** are checked by the API at the first sign-in, not by Keycloak. So a refused person has a Keycloak account and no access to the board. Admins and people who already have an account are not affected.
- **An invitation is a permission, not an email.** The app sends none, and says so.
- **"Rate limits on submissions per user"** is a number of requests within 24 hours. It counts the requests that still exist, so deleting one frees a place.
- **"Moderating content"** means that an admin may delete a request or a comment, but not rewrite somebody else's words.
- **"Retire" is not "delete".** A retired category or status stays on old requests. Delete works only when nothing uses it. The last category in use stays: the owner's decision ([T-19](docs/ai-log/T-19.md)).
- **"Account deletion"** removes the profile, the votes and the settings. Requests and comments stay as "Deleted user", because others have answered them. An admin cannot delete their own account in the app.
- **The author of a request does not vote for it automatically.**
- **Three gaps in the brief:** the numbers go from section 1 to 3 and from 6.5 to 6.7, and nothing follows "Two things worth stating plainly:". They were read as slips in the text.

## Next steps

With another week, in this order:
1. **Put it online, cloud-native, on a server (VPS):** a domain, a prepared server, the release images and test data. Keycloak's console stays closed to the outside. **A real mail server takes the place of Mailpit:** Mailpit shows every email to whoever can open it, and with "Forgot password" that is enough to take over any account, also the admin's.
2. **More protection:** a limit on the requests of one address at the proxy in front, and secrets from a secret store.
3. **Monitoring** of the server, the database and the application, with alarms, for example for emails that were given up.
4. **An AI agent that reads the errors.** It gets one chosen group of logs, looks for the cause and proposes a fix, only for what is necessary. The fix arrives as a pull request with the same CI and review as every other change. The agent does not deploy, its API key is limited, and personal data is removed from the logs first.
5. **Find duplicates by meaning.** Today "similar requests" compares letters, so "dark mode" does not find "night theme". The purpose of the product is to stop the same suggestion arriving five times, so this comes before other features.
6. **Tell the voters when a status changes,** by email, with a switch in the preferences.
7. **Speed, where it is measured to be needed.** We do not solve a problem before we have it. First measure the list and the search with data of a realistic size and under load. Then, only for the part that is slow:
   - more indexes, on columns that are read often and hold many different values;
   - a cache, in one of three places: for reads that repeat, in the memory of the API, or in the frontend;
   - pages for comments, and whether any part needs to be split off.
8. **Backups, with a tested restore.** A backup that nobody has restored is a hope.
9. The move to Prisma 8, which ends the audit findings.
