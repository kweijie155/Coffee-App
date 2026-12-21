# Prompts for Claude Code

Paste these one at a time at claude.ai/code with this repo selected. Start a new session for each milestone so each build begins with a clean context. Use Plan mode for prompts 1 and 2 so you can approve the approach before files change.

## 1. Spec interview (Plan mode, no code)

```
Read CLAUDE.md, then docs/knowledge-bank/README.md, 07-recommendation-engine.md,
08-photo-parsing.md and everything in docs/knowledge-bank/data/.

I want an MVP of this coffee app. Interview me with multiple-choice questions until
you could write the spec, then write it to SPEC.md. Cover: platform (installable phone
web app), screens and user flow, local data storage and export, the grinder calibration
flow, how photo parsing calls the Claude API without exposing a key, milestones, and what
is out of scope for v1. Don't write app code yet.
```

## 2. Milestone 1: the engine (Plan mode, then approve)

```
Build milestone 1 from SPEC.md: the recommendation engine as a pure TypeScript module
that loads docs/knowledge-bank/data/*.json at runtime and follows
docs/knowledge-bank/07-recommendation-engine.md. Write unit tests that reproduce every
case in docs/knowledge-bank/tests/golden_cases.json, using
docs/knowledge-bank/reference/reference_engine.py as the reference. Scaffold the project,
fill in the Commands section of CLAUDE.md, run the tests and show me the output.
```

## 3. Milestone 2: usable app without photos

```
Build milestone 2 from SPEC.md: a bean entry form (all BeanProfile fields, manual),
the recipe screen for espresso and filter (including the TCA flush instruction), a shot
timer with lever-up and first-drip taps, and the shot log with the two-axis taste input
from 10-tasting-and-feedback.md and the ordered next-shot rules. Store everything in
IndexedDB with JSON export/import. Deploy to GitHub Pages. Show me screenshots of each
screen on a phone-sized viewport.
```

## 4. Milestone 3: onboarding, calibration and learning

```
Build milestone 3 from SPEC.md: onboarding (basket coin test from 02-espresso.md, the
taste calibration exercises in 10-tasting-and-feedback.md, storage temperature question),
then the anchor-shot calibration for the Sculptor 064S with the full anchor_context,
per-feed-method anchors, the log-scale sensitivity model, per-bag dialed offsets, the
aging model and every guardrail in espresso_rules.json. Keep priors in config so a
re-anchor resets the learned layer without deleting logs. Add tests for each rule.
```

## 5. Milestone 4: photo parsing

```
Build milestone 4 from SPEC.md: photograph the bag front and back, resize to about
1500 px on the long edge, send to the Claude API through a serverless proxy, and get
back JSON that validates against BeanProfile in docs/knowledge-bank/data/schemas.json,
using the prompt in 08-photo-parsing.md and the glossary in data/bean_glossary.json.
Then show a confirm screen that highlights low-confidence fields. Walk me through
creating the API key and storing it as a secret, step by step.
```

## 6. Review before each merge

```
Use a subagent to review this branch against SPEC.md and docs/knowledge-bank/. Check
that every number comes from the JSON rule files, every requirement is implemented and
the golden cases pass. Report gaps that affect correctness and skip style.
```
