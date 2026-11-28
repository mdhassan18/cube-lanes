---
name: resume
description: Continue a project from its handoff package in a new session, new account or new machine - read the handoff, compare with live git, re-run lost background work, report where things stand, and wait for the start gate. Use when the session starts in a project with HANDOFF-PACKAGE, when the user says "resume", "continue where we left off", "pick up", or pastes the START-HERE prompt, or types /cube-lanes:resume.
---

# Resume

Goal: start as if nobody left. Read-only until the start gate (see `CORE.md`). Reading, git status, listing CI runs and checking jobs are always allowed; editing, pushing and deploying wait.

## 1. Find the package
Look for `HANDOFF-PACKAGE/` in the current folder, then each parent (stop at the home folder). Not found: say so and ask for its location (a copied package may sit elsewhere). Several found: use the nearest, mention the others.

## 2. Read, fully
In this order: `START-HERE.md` (if present), `HANDOFF.md`, `auto/state.md`. Skim `extra/` file names only; open files when the next step needs them. If the user pasted a START-HERE prompt, follow its reading list too.

## 3. Compare with live state
For every repo listed in `auto/state.md`:
- `git status -sb`, `git log -1 --format="%h %s"`, local branches.
- Fetch only if the settings or the user allow it (a fetch is read-only, but some projects forbid network use). If not fetched, say remote state is unchecked.
- Note differences: new commits, moved branches, uncommitted files that weren't there, missing repos.
Also check HANDOFF.md claims that are cheap to check (a file exists, a branch exists).

## 4. Check what was in flight
Take the **In flight** section item by item:
- CI runs and deploys: look up their current status with the project's CI command.
- Background commands, agents, sessions: they died with the old session. Check whether their output exists; if the work was lost, re-run it (tests, builds and watches as background commands) unless it is outward or destructive: those wait for the start gate.
- Waiting on a person: restate what is needed.

## 5. Restore memory if missing
Memory folder: `~/.claude/projects/<project-path>/memory/`, where `<project-path>` is the absolute path with every non-alphanumeric character replaced by a dash. If it's missing or empty and `HANDOFF-PACKAGE/auto/memory/` has files, copy them in (never overwrite newer files) and say so. If the cube-lanes plugin or other plugins named in START-HERE aren't installed, give the user the install commands; don't install them yourself.

## 6. Report (short), then wait
Use these headings:
- **Now**: where the work stands, overall %, when it was last updated.
- **In flight**: each item, its status now, what you re-ran.
- **Changed since**: differences found in step 3, teammates' new work.
- **Unverified**: anything the handoff marks tests-only or not checked, and anything you couldn't check here.
- **Next step**: the exact action, with its model and effort.

Then wait for the start gate (`start_gate` in the project settings; if missing, ask once as in `CORE.md`). A handoff existing is not a go. Update the **History** section of HANDOFF.md with one line when work begins.
