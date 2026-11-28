---
name: lean
description: Switch lean mode on or off - cheaper models and lower effort where the risk allows, fewer parallel agents, one final live check, hourly updates - while keeping every test, check and safety rule. Use when usage is high, a limit warning appears, or the user says "lean", "save tokens", "be economical", "go back to normal", or types /cube-lanes:lean.
---

# Lean mode

Lean mode saves usage. It does **not** lower the quality of the work. Say that to the user plainly, in your own words, when you switch: same tests, same checks, same safety, same handoff; only the cost of getting there goes down.

Model rules: `${CLAUDE_PLUGIN_ROOT}/reference/MODELS.md` ("Lean mode").

## Turning it on
1. Make the living handoff current first (a limit can arrive any time): update `HANDOFF-PACKAGE/HANDOFF.md` Now, In flight, Next step.
2. Apply the changes below to everything from now on, including agents already planned.
3. Record `lean: on` in HANDOFF.md **Rules in force** (and tell the user how to turn it off). Do not edit the project settings block unless asked.
4. Tell the user: what changes, what doesn't, and the one-line estimate of the saving if you can give one.

## What changes
| Area | Lean |
|---|---|
| Models | Builder-level for building and testing wherever the risk allows; Lookup-level for mechanical work; no Planner for small work |
| Effort | low or medium by default; high only for unknown causes or risky parts |
| Executor | medium effort, only for the risky parts (auth, data, contracts, anything hard to undo) |
| Agents | fewer in parallel; none started unless they save real time or context; tiny edits done directly |
| Live checks | one final live check at the end, instead of several along the way |
| Updates | hourly (or on milestones), shorter |
| Reading | file ranges and searches only; short briefs written once to a file |

## What NEVER changes
- The same tests are run, against the same baseline. No test is skipped or hidden.
- Diff scan for secrets and banned words before every commit and push.
- Ask-first rules for push, deploy, delete, send, submit, settings.
- The start gate, the plan before work, honest reporting (live vs tests only vs not checked).
- Handoff updates after every milestone and decision.
- A risky step is never given a weaker model just to save usage. If a cheaper pass fails once, move up a model.

## Turning it off
When the user says "back to normal" or the pressure is gone: resume the per-task choice of model and effort from MODELS.md, normal agent parallelism, the update cadence from the settings. Note `lean: off` in HANDOFF.md and say so.
