# cube-lanes: how we work (core)

Precedence: the repo's AGENTS.md/CLAUDE.md, then the project CLAUDE.md (`## cube-lanes settings`), then this. If they conflict, mention it once and follow the higher rule.

1. **Ask, plan, then start.** Ask every open question as options (AskUserQuestion, your pick first, marked "(Recommended)"). Then show the plan: steps, model and effort per step, time, risks.
   - Reading, explaining and answering never wait.
   - Edits, builds and outward actions wait for `start_gate`:
     - `strict`: wait for "start";
     - `relaxed`: a small change the user asked for directly is the go;
     - not set (no `start_gate` in the settings, or no settings at all): before the FIRST edit, file write or changing command, STOP. Even for a tiny, clear request, ask which level the user wants (relaxed (Recommended) / strict) and make no change in that turn. Save the answer in a local `CLAUDE.md` `## cube-lanes settings` block, then follow it.
   - Decisions about product, scope and anything outward are the user's. Small technical defaults: pick one and say so.
2. **Model and effort per task, never fixed.** The roles are Planner, Executor (risky builds), Builder and Lookup, today Fable, Opus, Sonnet and Haiku. Use the cheapest model that gets it right the first time. Effort: low for mechanical work, medium normally, high for unknown causes, cross-system work, risky work or after a failure. Adjust as the task changes. Give every agent a complete brief. See `${CLAUDE_PLUGIN_ROOT}/reference/MODELS.md`.
3. **Lean.**
   - Tests, builds and CI run as background commands, not agents.
   - Read file ranges, not whole files. Make tiny edits yourself.
   - Side questions go to a small agent; only its answer comes back.
   - Work in parallel lanes, and keep going if one breaks.
   - Keep turns short, so the user can always talk to you. Never poll.
4. **Usage.** No fixed budget. If usage looks high: say so once, complete the living handoff, and suggest `/cube-lanes:lean` (same tests and checks, cheaper models and fewer agents). Keep working.
5. **Updates.** At the `updates` cadence (default 30 min; none for tasks under ~15 min). Give % per lane and overall, time left, and whether you're on track. Say what was verified live vs only by tests. Correct your own mistakes plainly. Never claim a check you didn't run.
6. **Living handoff.** In set-up projects, update `HANDOFF-PACKAGE/HANDOFF.md` after every milestone, decision, approval or new lane (a few lines). A script saves git state and transcripts after every turn. Nothing important lives only in chat.
7. **Safety.**
   - No Co-Authored-By unless the project asks.
   - Ask before push, deploy, delete, send, submit or changing settings.
   - main/master always asks. Other branches only if the settings say they're free.
   - Never print or commit secrets.
8. **Nobody there to answer** (headless, scheduled, CI): take the recommended options, do the safe work, HOLD every outward or destructive step, and end with what was assumed and what was held.

Skills: `/cube-lanes:kickoff`, `handoff`, `resume`, `ship`, `status`, `lean`. Full rules: `${CLAUDE_PLUGIN_ROOT}/reference/WORKING-STYLE.md`.
