# Living handoff: specification

Goal: a new session, even in a different Claude account or on a different machine, continues **exactly** where the last one stopped, as if nobody left. A usage limit can end a session with no warning, so the package must be complete **at all times**, not only when someone asks for it.

## Folder (project root, git-ignored automatically)
```
HANDOFF-PACKAGE/
  HANDOFF.md          living, written by Claude (sections below); the single source of truth
  START-HERE.md       written by /cube-lanes:handoff: reading order, setup checklist, exact resume prompt
  auto/               written by the snapshot hook after EVERY turn, before compaction and at session end (no tokens)
    state.md, state.json   git state of every repo in the project (branch, HEAD, upstream ahead/behind, uncommitted files, stashes, recent commits, local branches, remotes without credentials)
    transcripts/<session>.jsonl (+ <session>/subagents/)   raw transcripts, as-is
    memory/            Claude's memory notes for this project
    rules/             copies of user, project and repo CLAUDE.md/AGENTS.md and launch.json files
    sessions.json      which sessions worked here, when, and where their transcripts are
    .snapshot.log      the hook's own log (errors never fail a turn)
  extra/              anything else a new session needs: plans, briefs, scripts, configs, screenshots (copied by Claude)
  archive/<YYYY-MM-DD-HHMM>/   dated full copies made by /cube-lanes:handoff
```
The snapshot hook only runs in **set-up** projects: `HANDOFF-PACKAGE/HANDOFF.md` exists, or the project CLAUDE.md has a `## cube-lanes settings` block.

## HANDOFF.md sections (keep the headings; keep each part short and current; replace, don't append forever)
1. **Now**: one paragraph. What we're doing, the current step, the overall %, the last update time (with time zone).
2. **Next step**: the exact next action, and the exact command or prompt if there is one.
3. **In flight**: running lanes, background commands, agents, sessions, CI runs, deploys. For each: what it does, how to check it, and what to re-run if it was lost.
4. **People and lanes**: who is who, their role and authority, teammates' lanes and their STATUS file locations, who approves what.
5. **Systems and access**: repos (path, remote, base branch, working branch), environments and URLs, cloud projects, VMs, CI pipelines, dashboards, tickets. Sign-ins needed (who signs in, and how). Secrets: **names and where they're stored only**. Local-only test logins for localhost apps may be written in full.
6. **Rules in force**: the project rules that matter (identity, commit format, push and deploy rules, banned words, don't-touch areas), the settings block values, and any user decisions that override defaults.
7. **Decisions and approvals**: dated list of who decided what, and why if it was given. Never drop entries; move old ones to `extra/decisions-archive.md` when long.
8. **Done**: per item: what changed, the commit hashes per repo, test counts, and **verified live / tests only / not checked**.
9. **Not done / open**: open bugs, unanswered questions, known risks, test records left on purpose, anything promised to someone.
10. **History**: a short log of sessions (date, account if it matters, what happened).
11. **Files**: an index of `extra/` and other important paths (plans, briefs, harnesses, backups).

## When Claude updates HANDOFF.md
- After every milestone, decision, approval, new lane, push, deploy or finding. Also when usage looks high, before compaction if it can, and before ending.
- Cheap updates: edit only the affected sections, a few lines each.
- Never write a secret value, apart from the local test-login exception.

## /cube-lanes:handoff (full package)
1. Update every HANDOFF.md section completely; check it against `auto/state.md` and live `git status`.
2. Copy plans, briefs and other important files into `extra/`.
3. Write START-HERE.md:
   - the reading order;
   - a new-machine/new-account checklist: install the plugins (marketplace commands), restore memory from `auto/memory` into the new account's project memory folder, sign-ins the user must do, tools to install;
   - the exact first prompt to paste.
4. Copy everything into `archive/<date-time>/`.
5. Optionally export the transcript (session export tool) into `extra/`.
6. Tell the user where the package is, and say that it is git-ignored and may hold raw transcripts: share it only on purpose.

## Resume
At start-up, the hook tells Claude a handoff exists. Claude then:
1. reads HANDOFF.md and `auto/state.md`;
2. compares them with live git state;
3. reports Now / In flight (re-run what was lost) / Changed since / Next step;
4. waits for the start gate.
In a new account, memory from `auto/memory` should be restored first (START-HERE says how).
