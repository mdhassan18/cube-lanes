---
name: kickoff
description: Set up a project for cube-lanes - read the code, write the local project CLAUDE.md with the cube-lanes settings block, record the test baseline, create the living handoff, ask questions as options, then wait for the start gate. Use when the user says "kickoff", "set up this project", "start a new project", "onboard this repo", or types /cube-lanes:kickoff.
---

# Kickoff

Rules for asking, plans and the start gate: `CORE.md` (already in context). Kickoff writes setup files only. It writes no product code, commits nothing, pushes nothing.

## 1. Find the project
- The project root is the folder the user works in. It may be: one git repo, a monorepo, several sibling repos in a plain folder (not itself a git repo), a non-git folder, or an empty new project. If unclear, ask which folder.
- List the repos inside (`.git` folders, one level down, or deeper for a monorepo's packages). Note each repo's remote and current branch.
- Empty project: skip the reading step. Ask what it will be (language, kind of app) and record that.

## 2. Read before asking (read-only)
For each repo: README, manifest files (package.json, pyproject, go.mod, pom, Cargo, csproj, ...), CI config, existing CLAUDE.md / AGENTS.md, docs folder, test commands, git log (last ~10 subjects, to learn the commit format).
- Several repos: use one small Lookup-level agent, and keep its report short. One repo: read it yourself.
- Read ranges, not whole large files.

## 3. Check tools (report, don't fix sign-ins)
Git remote and auth, runtimes the project needs, dependencies installed, test runner works, cloud or CI CLI logged in (if the project deploys). Anything needing a sign-in: tell the user what and how; the user signs in themselves.

## 4. Record the test baseline
Run the project's tests once (background command, not an agent). Write down the counts and the exact names of tests that already fail before any work ("known failing"). A broken baseline is a fact to record, not to fix now. No tests: write "none".

## 5. Ask the questions, as options
AskUserQuestion, at most 4 per round, Recommended first. Ask only what you couldn't read from the repo. **Nobody there to answer** (unattended run): don't ask. Write the Recommended value for every key, exactly as listed below (don't swap in a "safer" one), and list each one as assumed in your report. Cover all of these (several rounds if needed):
- `start_gate`: relaxed (Recommended) / strict
- `updates`: 30m (Recommended) / 60m / milestones
- `push_personal_branch`: ask (Recommended) / free
- `attribution`: none (Recommended) / claude
- `models`: default roles from `${CLAUDE_PLUGIN_ROOT}/reference/MODELS.md` (Recommended) / overrides
- `protected_branches` beyond main and master; `base_branch`; `banned_words` (words or ids that must never reach a commit)
- `team_status`: path pattern for per-person STATUS files (for example `STATUS-<name>.md`) or none
- Goals for the first session, priorities, deadline

## 6. Write the project CLAUDE.md (always local)
- Where: the workspace root if the repos are tightly linked, else one per repo. Same for several sibling repos: one at the common parent is usually best.
- **Never commit it.** Add `CLAUDE.md`, `AGENTS.md` (only if the repo doesn't already track it), `.claude/`, `HANDOFF-PACKAGE/` to `.git/info/exclude` of EVERY repo inside the project (create the file if missing; skip duplicates). If a repo already tracks a CLAUDE.md, don't touch it: put the settings block in a root-level local CLAUDE.md instead.
- **A CLAUDE.md or AGENTS.md already exists:** never overwrite. Ask (options: add only the settings block (Recommended) / replace / leave alone). Default is appending only `## cube-lanes settings`.
- New file, sections (facts only, guesses marked unverified, secrets by name only, never values): what it is, stack, commands (install, run, test, one test, build), directory map, configuration names, sibling repos and external systems, git workflow (base branch, commit format, what deploys), gotchas, known failing tests (from step 4).
- End with the settings block. The heading is exactly `## cube-lanes settings`, then lines `- key: value`:

```
## cube-lanes settings
- start_gate: relaxed | strict
- updates: 30m | 60m | milestones
- models: default            (or role overrides, e.g. "Builder: sonnet medium")
- push_personal_branch: ask | free
- protected_branches: main, master, <others>
- attribution: none | claude
- banned_words: <comma list, or empty>
- base_branch: <branch>
- test_command: <command>
- test_baseline: <counts, and failing test names, or none>
- team_status: <path pattern or none>
- deadline: <date/time or none>
- notes: <anything else the user decided>
```
Write every key, even if the value is `none`. Hooks read these keys exactly.

## 7. Create the living handoff
Create `HANDOFF-PACKAGE/HANDOFF.md` at the project root from the section template in `${CLAUDE_PLUGIN_ROOT}/reference/HANDOFF-SPEC.md` (headings 1 to 11, filled with what you now know: repos, remotes, branches, sign-ins needed, rules in force, test baseline, decisions made in this kickoff, with dates). This also marks the project as set up, so the automatic snapshot starts working. Ignore it in git as in step 6.

## 8. Present the plan, then stop
Show: goals, lanes, role and model and effort per step, time, risks, and what is not yet known. Then wait for the start gate set in the settings. Do not begin work.
