---
name: handoff
description: Build the full handoff package so a new session (another Claude account, another machine, or after a usage limit) can continue exactly where this one stopped. Use when the user says "handoff", "hand over", "I'm switching account", "new machine", "end of session", "write the handoff", or types /cube-lanes:handoff.
---

# Handoff (full package)

Spec: `${CLAUDE_PLUGIN_ROOT}/reference/HANDOFF-SPEC.md` (folder layout, the 11 HANDOFF.md sections). This skill runs its "/cube-lanes:handoff (full package)" steps. The goal: a new session with zero context continues as if nobody left. The living `HANDOFF.md` is kept current all along; this is the complete pass.

No `HANDOFF-PACKAGE/` yet: run `/cube-lanes:kickoff` first, or create the folder and HANDOFF.md from the spec.

## 1. Bring HANDOFF.md fully up to date
Fill every section, replace stale text (don't append forever). Check it against `HANDOFF-PACKAGE/auto/state.md` and the live `git status` of every repo. Make sure these are covered:
- **Now / Next step**: current step, overall %, time with time zone, the exact next command or prompt.
- **In flight**: every background command, agent, session, CI run, deploy: what it does, how to check it, what to re-run if lost. Anything promised to someone.
- **People and lanes**: for multi-team or multi-system projects, every person, team and system, their role and authority, who approves what. **Teammates' lanes** too: their branches, STATUS file locations, commits, what they're doing. Record their work as fully as your own; the next session may be solo.
- **Systems and access**: repos (path, remote, base and working branch), environments and URLs, cloud projects, machines, pipelines, tickets; sign-ins and who does them. Secrets: name and where stored only (secret manager entry, env file, password manager item), never the value. Local-only test logins for localhost apps may be written.
- **Rules in force**, **Decisions and approvals** (dated, never dropped), **Done** (commit hashes per repo, test counts, verified live / tests only / not checked), **Not done / open**, **History**, **Files**.

## 2. Copy what a new session needs into `extra/`
Plans, briefs, scripts, configs, harnesses, screenshots, backups, anything outside the repo that the work depends on. List each in the **Files** section. Large decision logs go to `extra/decisions-archive.md`.

## 3. Write START-HERE.md (in `HANDOFF-PACKAGE/`)
1. **Reading order**: START-HERE, HANDOFF.md, `auto/state.md`, then extra/.
2. **New machine / new account checklist:**
   - Get the repos (clone commands, branches) and the package folder itself (copy it; it is git-ignored).
   - Install the plugins (the marketplace add and install commands the user used; read them from the user's settings or ask).
   - Tools to install and sign-ins the user must do themselves.
   - **Restore memory** (step below).
   - Tell the user what is machine-specific (paths, tokens) and must be redone.
3. **The exact first prompt**, in a code block:
   > Read `HANDOFF-PACKAGE/START-HERE.md` and `HANDOFF-PACKAGE/HANDOFF.md` completely. Then run `/cube-lanes:resume`: tell me where we stand (now, in flight, what changed since, what's unverified, the next step). Then wait for me to say "start".

   Adjust the path if the package sits above the folder where the session will open.

### Memory restore steps (put these in START-HERE)
Claude's project memory lives at `~/.claude/projects/<project-path>/memory/`, where `<project-path>` is the project's absolute path with every non-alphanumeric character replaced by a dash (for example `C:\Work\my app` becomes `C--Work-my-app`). The auto snapshot keeps a copy in `HANDOFF-PACKAGE/auto/memory/`. On the new machine or account: open the project once so the folder exists (or create it with the new path's dashed name), copy the files from `auto/memory/` into it (don't overwrite newer files without asking), keep `MEMORY.md` as the index.

## 4. Archive
Copy the whole package (except `archive/` itself) into `archive/<YYYY-MM-DD-HHMM>/`.

## 5. Optional transcript export
If a session export tool is available, export this conversation into `extra/`. The hook already keeps raw transcripts in `auto/transcripts/`.

## 6. Self-check (don't skip)
Ask yourself: could a new session with zero context continue from this package alone? Read START-HERE and HANDOFF.md as that session. List every gap (an unexplained term, a missing path, a decision with no reason, a lane with no way to check it, an assumed sign-in) and fill each one. Then check there is no secret value anywhere in the package, apart from local test logins.

## 7. Tell the user
Where the package is. That it is git-ignored and may hold raw transcripts, so share it only on purpose. The exact resume prompt (repeat it in chat). Any gap you could not fill.
