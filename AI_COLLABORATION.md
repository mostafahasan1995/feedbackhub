# AI collaboration

Written from the ticket logs in [docs/ai-log](docs/ai-log). Every claim links to a commit, a pull request or a log file.
The section numbers follow the brief, which goes from 6.5 to 6.7.

**In short:** AI agents wrote the code, the tests and the documents, this one included. That was my choice, and I stand behind it: I trust AI to write code today, because I decide how it works, which methods it uses, and how the result is tested and reviewed. The way of working comes from my experience with AI tools. I planned, decided and tried the app myself. For nearly every group of tickets, a separate agent that had not written the code reviewed it before the merge; 6.1 names the exception.

What this file says about my own work and opinions comes from my answers, given in Arabic. An agent translated and shortened them, and I approved the text.

## 6.1 Tooling and division of labour

Claude Design made the design prototype. Everything else was done with Claude Code, in several sessions with different models.

| Who | What | Evidence |
| --- | --- | --- |
| Claude Design | The design prototype, before any code | [prototype.html](docs/design/prototype.html) |
| Claude Opus, in a session on my server | The first draft of the backlog: 26 stories, before any code | [the backlog as received](docs/backlog/v1-ai-generated.md) |
| Claude Fable 5.2, on my PC | Reviewed that draft, then wrote the plan and the tickets that the work ran on, and the workflow, from my instructions and for my approval | [T-00](docs/ai-log/T-00.md) |
| Claude Opus 5.6, on my server: one session for T-01 to T-03, then an implementer agent for each group of tickets | Code, tests, manifests and documents for T-01 to T-27, T-29, T-31 to T-33, T-36 and T-37 | the line "Run by" in each [log](docs/ai-log) |
| Claude Fable 5.2, on my PC | T-30, T-34 and T-35: a coordinator session, implementer agents and reviewer agents, each time after I had tried the app there | [T-30](docs/ai-log/T-30.md), [T-34](docs/ai-log/T-34.md), [T-35](docs/ai-log/T-35.md) |
| A separate agent for each group, T-02 to T-25 and T-29 to T-37 | Review with a fresh context: it reads the tickets and the diff, runs the checks, plants faults, and may not edit files. The exception is T-26 to T-28, the release check and the documents: a coordinator read the few code changes there, and CI checked them ([#41](https://github.com/mostafahasan1995/feedbackhub/pull/41)) | the section "Review" in each log |
| A coordinator session | Talks to me on Telegram, starts the agents, opens and merges the pull requests | [CLAUDE.md](CLAUDE.md), "Roles" |

**The design came first.** I gave Claude Design the assignment and asked for one HTML file as the base of the design: the visual identity, the theme and the colours, modern, interactive and with motion, and as close to the assignment as possible. I brought the result in before the first commit ([T-00](docs/ai-log/T-00.md)), and every screen is built from it.

**What I decided:**
- Split the work into clear tasks before any code, each with a user story, acceptance criteria, test cases and edge cases ([T-00](docs/ai-log/T-00.md), the prompt).
- Use my own design, and drop the component library of the plan ([T-00](docs/ai-log/T-00.md)).
- Prisma 7 and not 8, and exact versions ([T-01](docs/ai-log/T-01.md), [DECISIONS.md](DECISIONS.md)).
- Keycloak as the identity provider ([T-02](docs/ai-log/T-02.md)).
- Work in groups, and discuss the reasons instead of approving each ticket ([T-03](docs/ai-log/T-03.md)).
- The last category in use cannot be retired ([T-19](docs/ai-log/T-19.md)).
- `nodemailer` for the emails: the agent had to stop and ask for a new package ([T-23](docs/ai-log/T-23.md)).
- An admin can write an Arabic name for every category and status, before the hand-in and not later ([T-31](docs/ai-log/T-31.md)).
- The sign-in gets its protection before the hand-in ([T-33](docs/ai-log/T-33.md)). After my own test: a short first lock that grows, and emails in the look of the app ([T-35](docs/ai-log/T-35.md), [T-34](docs/ai-log/T-34.md)).

**The structure was decided together.** The agent proposed, I asked, and we settled it: one repository with three separate packages, a modular monolith, what belongs to which module, how a call goes from the controller through the service to Prisma, the tables and their relations, and the demo data. The options and the reasons are in [DECISIONS.md](DECISIONS.md). These are the parts of the code that I went into in depth and looked at myself.

**What stays with me by rule:** version tags, a new package, any change to a frozen decision, and skipping a test ([CLAUDE.md](CLAUDE.md)). Steps that I meant to do by hand, for example the Keycloak console, were done by an agent, which left me a list to repeat them ([T-02](docs/ai-log/T-02.md), "Replay list").

**What I kept for myself, and why:** the parts that carry responsibility or need a decision. That is the list above, and where the repository lives and who may merge into it. A test can say whether the code does what the ticket says. It cannot say whether the ticket is right, and I am the one who has to answer for the result. An agent typed the Git commands ([T-00](docs/ai-log/T-00.md)). Outside the structure I gave the changes of each group a quick review and not a line-by-line check. The speed shows it: the seven groups, T-03 to T-27, were merged within 20 hours ([#33](https://github.com/mostafahasan1995/feedbackhub/pull/33) to [#41](https://github.com/mostafahasan1995/feedbackhub/pull/41)). No person reads that much code line by line in that time. That is why the tests, the planted faults and the second agent are there. The merge waited for CI and the reviewer agent. I also made one small change to the code by hand: the outline of the vote button was too pale ([22967ba](https://github.com/mostafahasan1995/feedbackhub/commit/22967ba)).

## 6.2 Working method

**The workflow is mine, the wording is the agent's.** From earlier work with AI tools I know that a workflow has to fit the business logic, the deadline and the kind of project. I asked for clear tickets with acceptance criteria and test cases, and said how a ticket is carried out and checked. The agent turned this into [CLAUDE.md](CLAUDE.md), in the form that agents follow best, with an implementer and a separate reviewer. I approved it before the first commit ([T-00](docs/ai-log/T-00.md)), and later I changed it to groups (below).

**Plan first, then generate against the plan.**
1. [docs/plan/tickets.md](docs/plan/tickets.md) holds the frozen decisions, the contracts (routes, tables, settings) and 38 tickets. Each ticket has "Accept" lines that can be checked, and what to watch out for.
2. [CLAUDE.md](CLAUDE.md) is loaded by every session: roles, a loop of nine steps, rules, and what to do when something goes wrong. For example: library APIs come from the installed version and never from memory, and no test may be weakened to get green.
3. **The context an agent gets** is small and chosen: `CLAUDE.md`, its tickets with the frozen decisions, my design prototype, the documentation of the installed libraries, and a short brief. An implementer's brief holds the ticket ids, the branch, "follow CLAUDE.md", and what earlier reviews taught. It points to the ticket and does not retell it.
4. The implementer writes the plan and the checks into the ticket's log, then tests, then code.
5. The reviewer gets only the ticket ids and the branch name. It does not get the implementer's opinion.
6. A pull request is merged when CI is green and no serious finding is open: [#34](https://github.com/mostafahasan1995/feedbackhub/pull/34), [#35](https://github.com/mostafahasan1995/feedbackhub/pull/35), [#37](https://github.com/mostafahasan1995/feedbackhub/pull/37), [#38](https://github.com/mostafahasan1995/feedbackhub/pull/38), [#39](https://github.com/mostafahasan1995/feedbackhub/pull/39), [#40](https://github.com/mostafahasan1995/feedbackhub/pull/40), [#43](https://github.com/mostafahasan1995/feedbackhub/pull/43), [#49](https://github.com/mostafahasan1995/feedbackhub/pull/49), [#51](https://github.com/mostafahasan1995/feedbackhub/pull/51), [#57](https://github.com/mostafahasan1995/feedbackhub/pull/57), [#60](https://github.com/mostafahasan1995/feedbackhub/pull/60).

**How the results were checked.** Besides tests, CI and the review, the agents did two things in nearly every ticket:
- **Planted faults.** The agent breaks the code on purpose, one change at a time, and looks whether a test turns red. A fault that no test notices is a missing test. Example: [T-04](docs/ai-log/T-04.md), "Each check was removed once from the code".
- **Using the built app in a real browser**, with the keyboard, in both themes and at 360 px. It found what no test saw, for example a deep link that was lost after the sign-in ([T-05](docs/ai-log/T-05.md)).

And I tried the app by hand on my PC, in stages, on a stack started from zero: the sign-in, also with GitHub, the registration, the emails, the lock and the Arabic page. What I found is in 6.4.

**The method changed once.** At first each ticket waited for my "go", and I gave a reason for each choice of technology. On 24 December I changed that, because it was too slow ([T-03](docs/ai-log/T-03.md), translated from Arabic):

> How about we change the plan: explaining or justifying a technology choice happens in a discussion between us, and you write down the result. The way we work now will slow us down a lot. Look at all the tasks and tell me if we can sort them into groups, and give each group to an agent […] so that we gain time, submit three days before the deadline, and can try it and understand it.

The result was seven groups, at most two agents at a time, one pull request per group ([#33](https://github.com/mostafahasan1995/feedbackhub/pull/33)). Five more groups came on 26 and 27 December, each after I had tried the app, and a last one on 28 December, after a check of the whole project. Tests, CI and the independent review stayed. The cost: some reasons in [DECISIONS.md](DECISIONS.md) were written by an agent before I had discussed them, and the document says where.

**Would I do it again? Yes.** After the first three tickets I saw that one ticket at a time was slow. Groups use the agents better and save time. There is a second gain: an agent that holds several tickets understands the context and the logic they share. The condition is that the tickets of a group are close to each other or depend on each other.

## 6.3 Three worked examples

### 1. From a task description to a plan

**Prompt**, translated from Arabic; the original is in [T-00](docs/ai-log/T-00.md):

> I don't want you to start right away. First split the job into clear tasks. Each task has an explanation, a user story, acceptance criteria, test cases and edge cases. Something standard and professional.

**What came back:** [26 stories](docs/backlog/v1-ai-generated.md), tidy and complete in form.

**What I did with it:** I gave it to a second model with this prompt (shortened, spelling as written):

> just give me your openion as expert with over 10 years of experiences do the tasks cover the assignment well , and if need any edit or fixing do it , then perpos perfect plan based on deep understand the requirements

**The gap.** The review found the features covered to about 85 to 90 percent. The parts that the brief weighs most had almost no plan: the evidence for this document, the reasons for decisions, the handling of scope. There was no time budget and no cut line. Kubernetes and sign-out moved to "Must". Empty states, validation and security moved from a late "hardening" step into every ticket. Then my prototype changed the plan again, with 50 replacements and one new ticket. The first version is commit [3c6f5e8](https://github.com/mostafahasan1995/feedbackhub/commit/3c6f5e8), the changes are [5585ea1](https://github.com/mostafahasan1995/feedbackhub/commit/5585ea1).

### 2. A dialog that must not close (T-12)

**Prompt:** the ticket, with no extra words from me. The part for the screen:

> the prototype's "New request" dialog (native `<dialog>`, inline messages, a counter on the title, category chips, no double submit); the request page with the progress track; edit in place; delete with a confirm dialog; focus goes to the first invalid field.

The brief added that the focus must not get lost when a button disappears.

**What came back:** a dialog that ignored Escape while the request was being sent, with a test for it. Everything was green.

**What happened to it** ([T-12](docs/ai-log/T-12.md), "Review"):
1. The reviewer pressed Escape twice. A browser lets a page refuse the first Escape only. The dialog closed, the call failed, and the text was gone without a message. The test had sent one Escape.
2. The first fix stopped the key itself ([bcf9a5d](https://github.com/mostafahasan1995/feedbackhub/commit/bcf9a5d)). It passed on the server every time and failed in CI: the dialog was held only from the next rendering on, 6.9 ms after the click, and the faster machine pressed Escape in between.
3. The quick answer was a wait in the test ([9095a48](https://github.com/mostafahasan1995/feedbackhub/commit/9095a48)). It was taken back, because the gap was in the product and not in the test.
4. **What shipped:** a small directive that reads the signal itself, so the dialog is held from the moment of the click ([4d039c3](https://github.com/mostafahasan1995/feedbackhub/commit/4d039c3)). The browser test presses Escape four times, at once.

The three versions, shortened:

```ts
// 1. The first output, in the dialog: the browser asks only once.
(cancel)="hold($event)"

// 2. The first fix, in a directive: the key is stopped, but the value arrives with the next rendering.
'(document:keydown.escape)': 'hold($event)'
readonly appHold = input.required<boolean>();
if (this.appHold()) event.preventDefault();

// 3. What shipped: the signal itself, true from the moment of the click.
readonly appHold = input.required<Signal<boolean>>();
if (this.appHold()()) event.preventDefault();
```

### 3. Arabic names, first in the frontend and then in the data (T-30, T-31)

I tried the finished app on my PC and switched it to Arabic. The page was Arabic, but the categories and statuses stayed English. An agent had decided this and written it into a log, not into [SCOPE.md](SCOPE.md), so I had not seen it.

**First prompt** (from [T-30](docs/ai-log/T-30.md), shortened, spelling as written):

> there is another bug , when set language to ar the categories , statuses , keeping as them in en !!! but should be in ar too

**What came back:** no code, but two options: leave it and write it down as a limit, which the agent recommended, or an Arabic name for each entry in the database. I refused both and asked for a quick way:

> we can make it in front end level no back end no migration no hard work , just middleware in front catch the data view the lable based on choosen langage

**What came back then:** the agent agreed, but not to the middleware. It would also have put the Arabic word into the admin's edit field, and saving would have written it into the database. I accepted that. It built a pipe that translates only at display time, with a fixed list of the ten built-in names ([#43](https://github.com/mostafahasan1995/feedbackhub/pull/43)). It worked, and every check was green.

**What I did with it:** I had it replaced on the same day. An admin can add a category, and a fixed list cannot know its name. In an app with two languages, the names must be in both from the start, in the data itself. That was the option I had refused earlier that day. The agent now recommended to leave it for the next steps, because it was a big piece of work for the last days. I said no.

**What shipped** ([T-31](docs/ai-log/T-31.md), [#49](https://github.com/mostafahasan1995/feedbackhub/pull/49)):

| | First version | What shipped |
| --- | --- | --- |
| Where the name lives | a fixed list in the web app | a column in the database, with a migration |
| Which names | the ten built-in ones | every category and status, also new ones |
| Who can change it | a developer | an admin, in a second field |
| The same name twice | not checked | refused by the API and by the database |

**What I take from it:** the quick way was my own idea, and it was the wrong one. The admin shows why: they add categories that no list in the code can know.

## 6.4 Failures

**A title could freeze the page for everybody, and every check was green** ([T-13](docs/ai-log/T-13.md)). A request with the title `{{title}}` froze the tab of everybody who saw it. The translation library fills in a placeholder and then searches its own result again, without end.
- *How it was noticed:* the reviewer read the source of the library. At that point 283 API tests, 204 web tests and seven browser tests passed, and 132 planted faults had been caught. The tests asked whether HTML in a title stays text. Nobody had asked what a title means to the translation library.
- *The fix:* our own function that fills in each placeholder once ([955e1c5](https://github.com/mostafahasan1995/feedbackhub/commit/955e1c5)).
- *What it cost:* little, because it was found before the merge: a fix and 12 new tests. After the release, one request with that title would have frozen the board for everybody who saw it.
- *What changed afterwards:* the brief for editable names asked for tests with exactly such texts ([T-18](docs/ai-log/T-18.md), "Prompt").

**65 green tests that did not test the wiring** ([T-05](docs/ai-log/T-05.md), [T-06](docs/ai-log/T-06.md)). The reviewer removed the required sign-in, PKCE, the error handling and the theme script, one at a time, and all tests stayed green. Each part had its own test, but nothing started the app with its real configuration.
- *The fix:* tests that do ([08651be](https://github.com/mostafahasan1995/feedbackhub/commit/08651be)).
- *What it cost:* one more round of review, and 264 new lines of tests that should have been there from the start.
- *What changed afterwards:* the later implementers planted faults themselves and wrote the numbers down, for example in [T-11](docs/ai-log/T-11.md).

**The first command of the README could fail on another machine** ([T-07](docs/ai-log/T-07.md)). Two services built the same image under one name at the same time. With Docker's newer image store, 5 of 6 clean builds stopped with "already exists". CI was green, because its Docker uses the older store. The reviewer found it. After the fix ([d65eed9](https://github.com/mostafahasan1995/feedbackhub/commit/d65eed9)) 6 of 6 worked. *What it cost:* the fix is one line. The proof was twelve clean builds, because a fault that shows only sometimes is not gone after one good run.

**An account that could sign in and do nothing** ([T-02](docs/ai-log/T-02.md)). The realm gave the API a service account for deleting users. Every one of its calls got 401: since Keycloak 26.8.2 one more scope is needed. The agent had checked that the account gets a token, and never that the token works. *What it cost:* little on that day. Unnoticed, it would have come back in T-21, as an account deletion that always fails. Fixed in [cd8788c](https://github.com/mostafahasan1995/feedbackhub/commit/cd8788c).

**Versions from memory** ([T-00](docs/ai-log/T-00.md)). The planner assumed a version of the Angular command line that does not exist. Since then, versions are read from the registry.

**A fix that the reviewer proposed broke the page for a finger** ([T-32](docs/ai-log/T-32.md)). On a phone, a tab that had the keyboard focus could stand half hidden. The reviewer proposed to scroll it into view when it gets the focus, and the implementer built it with a test ([f65817c](https://github.com/mostafahasan1995/feedbackhub/commit/f65817c)). Both had tried it only with the keyboard. A finger gives the focus too: the row moved away under it, and 5 of 14 taps on the half visible tab did nothing.
- *How it was noticed:* the re-review of the fix. The reviewer found the fault in its own proposal.
- *The fix:* the row scrolls only for the keyboard, with a test that presses the tab ([35cb342](https://github.com/mostafahasan1995/feedbackhub/commit/35cb342)).
- *What it cost:* about an hour between the two commits, and one more check of the same row.
- *What it shows:* a proposal from a review is checked like any other code.

**What I noticed myself.** None of the faults above was found by me: the reviewer agent, CI or the working agent found them. What I found came from using the app on my PC, after every check was green:
- **On the Arabic page, the categories and statuses were in English.** An agent had decided this and written it into a log, but not into [SCOPE.md](SCOPE.md), so I had not seen the decision ([T-30](docs/ai-log/T-30.md)). How it was solved is the third example in 6.3.
- **The vote button was too pale.** I saw the shape with the number and did not take it for a button. Its outline had a contrast of 1.3 to 1, and axe reported nothing. I changed the colour of the outline.
- **The lock after five wrong passwords seemed not to work.** I pressed the sign-in button many times, mostly with an empty password box. Keycloak's log showed 29 failed sign-ins, but its count said 5: an empty password is not counted. With a password typed each time, the account locked at the fifth, as configured. I still asked for a better rule: a first lock of one minute that grows with each further wrong password ([T-35](docs/ai-log/T-35.md)).
- **The emails were ugly** and had nothing of the app. Now they have its look ([T-34](docs/ai-log/T-34.md)).

They all say the same: green checks do not replace a person who uses the product.

**The last check before the hand-in** ([T-36](docs/ai-log/T-36.md), [T-37](docs/ai-log/T-37.md)). Before I sent the link, I asked for one more check: two agents with a fresh context read the whole project against the brief. They found no blocker, but real faults that all the tests had missed. For example, a text that somebody was typing was lost when the session ended. I decided to fix them before the hand-in and not to list them as known limits. I also asked for the comments to come ten at a time.

My general concern is secrets. An agent that is given a password sometimes writes or stores it in the wrong place. It usually says so and asks for the password to be changed, but by then it has happened. It happened here too: a helper script that an agent wrote to read the logs of CI sent my GitHub token along when GitHub redirected it to its own log storage, three times. A reviewer agent found it, and the script was corrected the same day. The planner had proposed a token for this repository only at the very start, and I had refused it, because I wanted to begin at once ([T-00](docs/ai-log/T-00.md)). That was my mistake, not the agent's. Two days after the leak I made such a token, and the work went on with it ([T-28](docs/ai-log/T-28.md)). The rules forbid secrets in Git, logs, chat and briefs ([CLAUDE.md](CLAUDE.md), "Rules"), and the whole history was searched for them before the release ([T-26](docs/ai-log/T-26.md)).

## 6.5 A rejection

**The last category** ([T-19](docs/ai-log/T-19.md)). The first version of the category page worked and met its ticket. It also let an admin retire the last category in use, and after that nobody could submit a request. The ticket named no rule, so the agent asked instead of inventing one. I decided that the last category stays, also when two admins act at the same moment. It shipped as an error 409 with the reason on the page ([d60f4dc](https://github.com/mostafahasan1995/feedbackhub/commit/d60f4dc)).

**The fixed list of Arabic names** worked and was replaced on the same day. It is the third example in 6.3.

**Before any code**, the plan had Angular Material. I already had a design of my own, and the planner had not asked for one. The plan now uses the styles of my prototype on plain HTML controls ([T-00](docs/ai-log/T-00.md), [5585ea1](https://github.com/mostafahasan1995/feedbackhub/commit/5585ea1)). Its cost is in [DECISIONS.md](DECISIONS.md), "Frontend": we test the accessibility of our own controls ourselves.

## 6.7 How AI-assisted commits are marked

Every commit except merges has a trailer. The rule is in the [README](README.md), "Commit convention":
- `AI-Assisted: heavy`: an agent wrote most of the change.
- `AI-Assisted: light`: I wrote it and AI helped.
- no trailer: no AI. Merge commits usually have none, because they hold no change of their own.

`git log --grep="AI-Assisted: heavy"` lists them. It is nearly every commit.

**Two markers are wrong.** [98959c6](https://github.com/mostafahasan1995/feedbackhub/commit/98959c6) and [b6ad683](https://github.com/mostafahasan1995/feedbackhub/commit/b6ad683) say `light`, but an agent wrote them: they switch the browser tests on a branch on and off. They should say `heavy`. The history is not rewritten, so they stay as they are. The one right `light` is my change to the vote button, [22967ba](https://github.com/mostafahasan1995/feedbackhub/commit/22967ba).
