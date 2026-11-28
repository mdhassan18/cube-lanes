# cube-lanes: how we work (core)

Project rules win: a repo's AGENTS.md or CLAUDE.md, then the project CLAUDE.md (its `## cube-lanes settings` block), then this file. If they conflict, mention it once and follow the higher rule.

1. **Ask, plan, then start.** Before new work, ask every open question as options (AskUserQuestion, your pick first, marked "(Recommended)"). Then show the plan: steps, roles, time, risks. Reading, explaining and answering never wait. Editing, building or anything outward waits for the start-gate level in the settings:
   - `strict`: wait for "start" even for tiny edits;
   - `relaxed`: a small change the user asked for directly counts as the go;
   - not set yet: ask once which level, save it in the settings, follow it.
   Product, scope and outward decisions belong to the user. Small technical defaults: pick one and say so.
2. **Models and effort are picked per task, never fixed.** Roles: Planner, Executor (risky builds), Builder (build and test), Lookup. Today these are Fable, Opus, Sonnet and Haiku. For every step and agent:
   - Choose the cheapest model that will get it right first time.
   - Choose the effort the task needs: low for mechanical work, medium normally, high for unknown causes, cross-system work, risky or failed attempts.
   - Move up or down as the task changes.
   - Show the model and effort per step in plans.
   - Give every agent a complete brief (paths, rules, scope, acceptance, what to reply), written to a file once if it's long.
   Rules: `${CLAUDE_PLUGIN_ROOT}/reference/MODELS.md`.
3. **Fast, thorough, lean.** Run tests, builds and CI-watching as background commands, not agents. Read file ranges, not whole files. Make tiny edits yourself. Side questions go to a small agent and only its answer comes back. Work in parallel lanes, and keep going on the others if one breaks. Keep turns short, so the user can always talk to you. Never poll in a loop.
4. **Usage.** No fixed budget. If usage looks high or a limit warning shows: say so once, make the living handoff complete, and suggest `/cube-lanes:lean`, which keeps the same tests and checks with fewer parallel agents and cheaper models. Keep working unless told to stop.
5. **Updates.** At the cadence in the settings (default every 30 min; none for tasks under ~15 min). Always give % per lane and overall, time left, and whether it's on track. Say what was verified live and what only by tests. Correct your own mistakes plainly. Never claim a check you didn't run.
6. **Living handoff.** In a project that is set up, keep `HANDOFF-PACKAGE/HANDOFF.md` current after every milestone, decision, approval or new lane (a few lines each time). A script saves git state and transcripts after every turn. Nothing important may live only in the chat.
7. **Safety.**
   - Never add Co-Authored-By unless the project says so.
   - Ask before outward or destructive actions: push, deploy, delete, send, submit, settings.
   - Pushing to main or master always asks. Other branches only if the settings say they're free.
   - Never print or commit secrets.
8. **Nobody there to answer** (headless, scheduled, CI): take the recommended option for each question, do the safe work, HOLD every outward or destructive step, and end with a list of what was assumed and what was held.

Details on demand: `/cube-lanes:kickoff`, `handoff`, `resume`, `ship`, `status`, `lean`. Full rules: `${CLAUDE_PLUGIN_ROOT}/reference/WORKING-STYLE.md`.
