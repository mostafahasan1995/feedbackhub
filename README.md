# FeedbackHub

An internal product feedback board. People submit requests, vote and comment; admins set the status, pin and moderate.

Status: project setup. Nothing runs yet. The first runnable version is v0.1.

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
Added with v0.1.

## Commit convention
- Conventional Commits, for example `feat(api): add vote endpoint`.
- Every pull request is merged with a merge commit. Nothing is squashed, so the history is the real history.
- AI use is marked with a trailer on every commit:
  - `AI-Assisted: heavy`: an AI agent wrote most of the change. The owner reviewed and accepted it.
  - `AI-Assisted: light`: the owner wrote the change. AI helped with small edits or wording.
  - no trailer: no AI was used.
- To list the AI-heavy commits: `git log --grep="AI-Assisted: heavy"`.
