---
name: ship
description: Pre-commit and push checklist - rebase on the latest base, run tests against the baseline, scan the diff for secrets and banned words, commit in the project's format, push by the project's rules, watch CI to the end, smoke-test deploys. Use when the user says "ship it", "commit and push", "push this", "open a PR", "release", or types /cube-lanes:ship.
---

# Ship

Details behind this list: section 6 of `${CLAUDE_PLUGIN_ROOT}/reference/WORKING-STYLE.md`. Settings come from the project's `## cube-lanes settings` block. The guard hook also asks before risky commits and pushes; this checklist runs first so its prompt is a formality. Pushing is outward: it needs the user's yes unless `push_personal_branch: free` and the target is a personal branch.

## Before committing
1. **Fetch and rebase** on the latest `base_branch` (teammates push constantly). Conflicts: resolve only if clear; otherwise stop and ask.
2. **Tests vs baseline.** Run `test_command` as a background command (not an agent). Compare with `test_baseline`: only failures listed there are allowed. Any new failure: fix it first. Never skip, disable or hide a test.
   - **Flaky test that isn't ours:** re-run once. Still failing: ask whether to fix it properly. Never hide it.
3. **Diff scan** (`git diff --staged`, and untracked files you'll add): look for
   - secrets: keys, tokens, passwords, private keys, connection strings, real logins;
   - every word in `banned_words`;
   - local-only files (below).
   Fix leaks inside the commit before they reach shared history.
4. **Local-only files are never committed:** CLAUDE.md and AGENTS.md (unless the repo tracks them), `.claude/`, `HANDOFF-PACKAGE/`, local logs, plan or apply output. Stage files by name, not `git add -A`.

## Commit
- One commit per batch of related work.
- Subject: one plain sentence saying what the user now sees. Use the project's prefix or tag convention if it has one (check recent `git log`).
- Body (optional): cause, change, tests with counts.
- **No Co-Authored-By line** unless `attribution: claude`; then end with the attribution lines the environment gives you.
- Use the git identity already configured. Never change it.

## Push
| Target | Rule |
|---|---|
| `main`, `master`, anything in `protected_branches` | always ask first, even if the user said "ship" |
| personal or feature branch | free only if `push_personal_branch: free`, otherwise ask |
| force-push, deleting a remote branch | always ask |
Ask once per push, naming the repo, branch and commit subjects. Never push anything you haven't scanned.

## Cross-repo changes
Deploy the side that works on its own first (the new code that is inert until the other side changes), so the environment is never half-broken. State the order in the plan.

## After the push
1. **Watch CI to the end** with a background command (the CI CLI's "watch" or a single wait-until-done command). Never a polling loop. Keep working on other lanes meanwhile.
2. CI red: read the log, **fix forward** with a new commit (no history rewriting of pushed commits).
3. If it deploys: smoke-test the deployed environment with one real check of the changed behaviour. Report it as verified live; if you couldn't, say "tests only".
4. Update `HANDOFF-PACKAGE/HANDOFF.md`: Done (commit hashes per repo, test counts, live or tests-only), In flight (CI run), Decisions (the push approval, dated).

## Report
Branch, commit hashes, test result vs baseline, scan result, push result, CI and deploy result, and what is still unchecked.
