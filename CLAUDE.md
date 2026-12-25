# FeedbackHub: how agents work in this repo

This file is the workflow. What to build is in `docs/plan/tickets.md`: frozen decisions, contracts, tickets.
We cut scope, never quality. Build exactly what the ticket says, nothing more.

## Roles
- **Owner** (human): approves the group plan and every change to it, discusses the reasons, makes tags, does every "by hand" step.
- **Coordinator**: the session that talks to the owner. Starts the implementers and the reviewers, opens and merges the PRs, writes nothing on a group's branch while its implementer runs.
- **Implementer**: the one agent that runs a group of tickets. The only writer of that group's branch.
- **Explorer**: the built-in `Explore` subagent. Read-only search of code and docs, to keep your own context small.
- **Reviewer**: the `reviewer` subagent. Fresh context, cannot edit files. Checks the diff against the ticket before every PR.

One group = one branch = one PR = one implementer. The groups are listed in `docs/plan/tickets.md`. Never two writers on one group or in one working tree. At most two implementers at a time.

## Ticket levels
Each ticket's level is listed in `docs/plan/tickets.md`.
- **A** (security, data, infrastructure): session effort `high`, reviewer effort `max`.
- **B** (normal feature): session effort `medium`, reviewer effort `high`.
- **C** (mechanical work, documents): session effort `medium`, no reviewer. CI and the owner are the check.

A group is reviewed at the highest level among its tickets. The owner sets the session effort with `/effort`. You pass the reviewer's effort when you start it. If a level does not exist on your model, use the highest one below it.

## The group loop
The owner approved the groups on 24 Dec 2026, so no ticket waits for a "go". Steps 1 and 7 to 9 are the coordinator's, steps 2 to 6 the implementer's, ticket by ticket in the group's order.
1. **Sync.** `git switch main`, `git pull`. The tree is clean, CI on `main` is green, every "Needs" ticket is merged, is earlier in the same group, or is running in the other group with its contract frozen in the plan. In the last case, build against the contract, and before the PR merge `main` and test against the real thing.
2. **Explore. Change nothing.** Read the ticket, the code it touches, and the installed docs of each library you will use.
3. **Plan.** Start `docs/ai-log/T-NN.md` with your 3 to 5 steps, the tests you will write, and the choices the ticket leaves open with your pick and the reason. Do not wait. Stop only for what "When something goes wrong" sends to the owner.
4. **Checks first.** Work on the group's branch, `gN-short-name`. Turn each "Accept" line into a test and see it fail for the right reason. Where a test is not possible (manifests, by-hand steps), write the exact command and the expected result. Commit.
5. **Build in small steps.** Make the tests pass one at a time. Commit each working step.
6. **Prove it.** Run the full check (see Commands). For a screen, also open it and use it with the keyboard. Keep the real output.
7. **Review.** One `reviewer` per group, with the ticket ids and the branch name, nothing else. Fix each blocker and should-fix, or answer it with evidence. One re-review. Still no agreement: the owner decides.
8. **PR.** Fill the template: what and why; proof (pasted output); review result; tests changed; noticed, not fixed; what the owner should be able to explain. Add `Closes #issue` for every ticket of the group. Merge with a merge commit when CI is green and no blocker or should-fix is open.
9. **Close.** Finish the ticket logs before the merge. Send the owner a short summary: what was built, why, and the interview questions with answers. Then start the next group.

If your context gets long or you lose the thread: write the state into the ticket log and continue from it in a fresh session.

## Rules
- Stay inside the ticket. No extra features, files, refactors or packages. A package the ticket does not name needs the owner's yes.
- Library APIs come from the installed version (README, typings, `--help`, official docs), never from memory. NestJS 12, Angular 22 and Keycloak 26.8 are newer than most model knowledge. Not sure: say so and stop.
- Never weaken, skip or delete a test, a lint rule or a security check to get green.
- No secrets in git, logs, chat or subagent briefs. `.env` is untracked. `.env.example` lists every key.
- Commits: Conventional Commits, English, small. Trailer `AI-Assisted: heavy` or `AI-Assisted: light`. No tool or model attribution, no `Co-Authored-By`.
- Never tag, force-push, or skip hooks or CI. Only the coordinator merges, and only as step 8 says. The owner allowed this on 24 Dec 2026.
- A permission prompt or a safety block is a stop sign. Do not reword or retry to get past it. Report it to the owner.
- "Done" always comes with the command and its real output.

## Done means
- Every "Accept" line passes, with the output in the PR. Lint, type check and tests are green locally and in CI.
- New API route: DTO validation, problem+json errors, a row in the role matrix test, `docs/openapi.json` regenerated.
- New screen: loading, empty and error states; usable by keyboard with visible focus; works at 360 px; all text through translation keys.
- Config or behaviour changed: `.env.example` and README updated in the same PR.

## Subagents
- Allowed: `Explore`, `reviewer`, and one implementer per group. Nothing else without the owner's yes. No agent teams, no workflows.
- A brief has four parts: the goal, what to read (file paths), what to return, the limits. It points to the ticket; it never retells requirements from memory.
- Check what a subagent reports before you rely on it.
- Two groups run at the same time only in two working trees. The server has one compose stack for both: nobody deletes its volumes or recreates a container without the coordinator.

## Review (the reviewer's job)
Input: the ticket ids and a branch. Read the tickets, then `git diff main...HEAD`, then run the checks yourself. Do not edit files.
Report findings, most serious first. Each one has: level (blocker, should-fix, note), `file:line`, a concrete case where it goes wrong, a fix idea.
Look for:
- An "Accept" line with no test, or a test that would still pass if the code were wrong.
- Tests weakened, skipped or deleted.
- A route without a token check, role check, ownership check or matrix row. A DTO that accepts fields it should not.
- Secrets, tokens or personal data in code, logs or fixtures.
- Work outside the ticket. A package nobody approved.
- A broken contract or frozen decision from `docs/plan/tickets.md`.
- A screen without a loading, empty or error state, not usable by keyboard, or with text outside translation keys.
- A migration that loses data, or that a second `prisma migrate dev` would change.

When there is nothing, say "no findings".

## When something goes wrong
- **A download or install fails:** check the network first, retry once, then report. Never change proxy or firewall settings.
- **You do not know an API:** read the installed docs. Still unclear: stop and ask. Never guess.
- **A new test fails:** normal. Fix the code.
- **An old test fails (you broke something):** stop the feature. Find the cause in your diff (`git bisect` if it is not obvious). Fix the code. Change the test only when the ticket changes that behaviour, and list it under "tests changed" in the PR.
- **A test passes only sometimes:** that is not green. Run it 5 times and find the race or the missing wait. Never loop until it passes. Skipping it needs the owner's yes and an issue.
- **CI is red on your PR:** fix it on the same branch. A red PR is never ready and never merged.
- **`main` is red:** nothing else starts. Fix forward within 30 minutes, or propose a `git revert` of the merge to the owner.
- **The ticket is unclear, wrong or against a frozen decision:** stop before coding. Give the owner the options and your pick. A contract or a decision changes only by a PR to `docs/plan/tickets.md`.
- **You find another bug:** one line under "noticed, not fixed" and an issue. Do not fix it here.
- **You are stuck** (30 minutes on one error, or two failed fixes with the same idea): stop. Write in the ticket log what you tried, the evidence, your best guess and the options. The owner chooses: another approach, higher effort in a fresh session, or a cut.
- **Your branch is behind `main`:** `git merge origin/main` into it and run the checks again. Never rebase pushed commits.

## Deployment
- A ticket is done when its group is merged. Deployment happens per version, not per ticket.
- The owner tags `vX.Y.Z` when a stage is merged and `main` is green. CI then builds both images once and pushes them as `sha-<commit>`, runs the browser journeys and the Kubernetes proof on them, and only then gives them the tag `vX.Y.Z`.
- VPS demo: check out that tag, set `VERSION` in `.env`, `docker compose -f compose.yaml -f deploy/compose/compose.release.yaml --profile full up -d`, wait for health, then check `/`, `/api/health/ready` and one sign-in.
- The check fails: put the previous tag back first, look for the cause second.
- Migrations only go forward. To undo one, write a new migration.

## Ticket log
`docs/ai-log/T-NN.md` is the ticket's memory and the evidence for AI_COLLABORATION.md. Start it at step 3, update it whenever you stop, finish it before the merge.
It holds: the prompt (the ticket id and the owner's extra words, as written); the plan; what the first attempt got wrong and how it was noticed; what the owner changed or rejected; the review findings and what changed.
Facts only. Never invent an entry.

## Commands
- `docker compose up -d --wait`: PostgreSQL, Keycloak, Mailpit and the gateway. Needs `.env`, a copy of `.env.example`. Added by T-02.
- `npm run check` in `apps/api` and in `apps/web`: lint, type check and tests. Added by T-03 and T-05.
- In `apps/api`: `npm run openapi` after a route changed (writes `docs/openapi.json`); `npx prisma migrate dev --name <what>` after the schema changed; `sh test/image.sh <image> <network> <DATABASE_URL>` checks a built image. Added by T-03. `npm run seed` adds the demo data, in the image `node dist/seed/main.js`. Added by T-10.
- In `apps/web`: `npm start` serves the app for the gateway; `sh test/image.sh <image>` checks a built image. Added by T-05.
- `docker compose --profile full up -d --build --wait`: the whole stack on port 8090; then `docker compose exec api node dist/seed/main.js` for the demo data. Added by T-07.
- `sh deploy/compose/test-logs.sh`: checks that the gateway writes no search and no draft title into its log. Added by G6 for T-20.
- `kubectl apply -k deploy/k8s/overlays/local`: the stack on a k3d cluster, port 8091. Needs `secrets.env` there and the imported images (README, "On Kubernetes"). Added by T-16.
- `npm run e2e` in `e2e`: the browser journeys against the running stack; `npm run check` there: type check. A new journey is one file `e2e/tests/journey-N-<name>.spec.ts`; the sign-in and the axe check are in `e2e/support`. Added by T-07.

A ticket that adds or changes a command updates this list in the same PR.

## Where you run
The VPS session runs the tickets, driven by the owner on Telegram. The owner's PC is not always on, so no step may wait for it. When it is on, the owner pulls `main`, runs the stack and looks at the screens.

VPS (a live server with other apps):
- In this repo, this file wins over the server's global rules. The plan is `docs/plan/tickets.md`. `docs/backlog` is history, not a plan.
- Touch only `~/feedbackhub`, its second working tree `~/feedbackhub-b`, and the compose project `feedbackhub`. Never stop, restart, remove or prune anything else. Never run `docker system prune`.
- Publish ports on 127.0.0.1 only. Every container gets a memory limit. No system packages. Never change PATH, shell start files or the system Node.
- One heavy job at a time: a web build, a test run or the full stack. Web builds, web tests and browser tests run in containers.
- A ticket marked `PC` runs here too. The browser is the headless one in the Playwright image: use the screen there with keyboard keys. Save the screenshots the ticket asks for under `docs/ai-log/T-NN/`, show them in the ticket log, and send them to the owner on Telegram.
- No Kubernetes here: CI proves the manifests.
- A "you, by hand" step while the owner is away from the PC: do it from the official docs and write a replay list into the ticket log (each click or command, with one line of why). The owner replays it later. Tagging always stays with the owner.
- The owner's decisions and questions come by Telegram. Answer every Telegram message with the reply tool, never only in the terminal.
- Never write the server IP or the names of the owner's other projects in the repo, a PR or the demo link.
- A change to the shared edge proxy is additive and shown to the owner before it is applied.
- The coordinator stays free to answer: each implementer is a background agent. Its brief holds the ticket ids, the branch name, the working tree, "follow CLAUDE.md steps 2 to 6", and what the coordinator learned that is not in the repo. `git push` uses the stored git credentials: no token, and no path to one, in a command or a brief.
- No `reviewer` agent in your session: start a general agent instead. Its brief holds only the ticket ids, the branch name and "follow the Review section of CLAUDE.md; do not edit files".
- One implementer works in `~/feedbackhub`, the second in `~/feedbackhub-b`.

Windows PC (the owner's machine: for looking at the result and for the by-hand replays):
- PowerShell 5.1 (no `&&`). All traffic goes through a slow local proxy.
- Little free RAM, and Docker has 4 GB: never run k3d and compose together. Port 8080 is taken; the app uses 8090.
- Node 24 is not on the system PATH: put the project's Node first on PATH for the session only.
- Browser tests use `channel: 'msedge'` and skip the browser download.
