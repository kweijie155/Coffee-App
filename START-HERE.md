# Start here: moving this to Claude Code

You need a GitHub account and a Claude plan that includes Claude Code cloud sessions (Pro, Max, Ultra or Team).

## 1. Make the repo (5 minutes)

1. On GitHub, create a new private repository, for example `coffee-app`, with a README. Cloud sessions need an existing repo to start from.
2. Unzip this package. In the new repo, choose Add file > Upload files, drag in everything from the unzipped folder (`CLAUDE.md`, `START-HERE.md`, `.gitignore`, `docs/`), and commit to `main`. On a Mac, `.gitignore` is hidden in Finder; press Cmd+Shift+. to show it before dragging.
3. Check that `CLAUDE.md` sits at the top level of the repo, not inside a subfolder.

## 2. Connect Claude Code (one time)

1. Go to claude.ai/code and sign in.
2. Follow the prompt to connect GitHub.
3. Install the Claude GitHub App on the account that owns `coffee-app`. Private repos only show up once the app is installed with access to that repo.
4. Keep the Default environment.

## 3. Build in milestones

Open `docs/PROMPTS.md`. For each prompt:

1. Start a new session at claude.ai/code and select the `coffee-app` repo.
2. Use Plan mode for prompts 1 and 2 (in the input box's + menu, under Permission mode), so you approve the plan before files change.
3. Paste the prompt. Answer the interview questions in prompt 1; they become `SPEC.md`.
4. When Claude finishes, open the diff, leave comments on lines you want changed, then create a PR and merge it on GitHub.
5. Run prompt 6 (the review) before merging each milestone.

## 4. Later: photo reading

Milestone 4 calls the Claude API to read bag labels. That needs an API key from the Claude Console, billed separately from your Claude plan. Anthropic's vision docs put a 1-megapixel image at about US$1.30-5.20 per thousand images depending on the model; the prompt and the JSON reply add to that, so check the pricing page for the model you pick. The key must live in a serverless function's secret settings, never in the repo or the web page. Prompt 5 asks Claude to walk you through it.

## What's in this package

| Path | What it is |
|---|---|
| `CLAUDE.md` | Standing instructions Claude Code reads at the start of every session |
| `docs/PROMPTS.md` | The six prompts, in order |
| `docs/knowledge-bank/` | The coffee knowledge bank v1.1: guides, JSON rules, reference engine, golden tests |
| `docs/review/expert-review.md` | The independent expert review behind v1.1 |
| `.gitignore` | Keeps secrets and build output out of the repo |
