# cube-lanes

A way of working with Claude Code that is **fast, thorough and token-lean on any codebase**, and **never loses its place**.

- **Ask, plan, then start.** Claude asks every open question as options, with its recommendation first. It shows the plan (steps, model and effort per step, time, risks) and starts at your project's start gate.
- **Model and effort per task.** Planner, Executor, Builder and Lookup roles. The model *and* the effort are chosen per task, from what the task needs. One table maps roles to today's models.
- **Lean by design:**
  - a short core (~1,000 tokens) is added at start, with the details in skills that load only when used;
  - tests and CI run as background commands;
  - side questions go to small agents;
  - lanes run in parallel.
- **Progress you can trust.** Updates give % per lane and overall, time left, and whether you're on track. Each item says whether it was verified live or only by tests.
- **Living handoff.** In a set-up project, a script saves the git state of every repo, the raw transcripts, memory notes and the rules in force **after every turn**. It runs in the background, costs no tokens, and you never wait for it. Claude keeps `HANDOFF-PACKAGE/HANDOFF.md` current at every milestone. A new session, even in another account or on another machine, reads it at start-up, tells you exactly where things stand, and waits for you.
- **Safety guards that ask, never silently block:**
  - pushing to main/master or a protected branch;
  - force-pushing, or deleting remote branches;
  - deleting files outside the project;
  - `git reset --hard`, `git clean -f`;
  - committing secrets, banned words, local-only files, or a Co-Authored-By line your project didn't ask for.
- **Nobody there to answer?** In headless, scheduled or CI runs, Claude takes the recommended options and does the safe work. It holds every outward step and reports what it assumed.

## Install
Claude Code 2.1+ and Node.js 18+ (the hooks are small Node scripts; without Node, the rules still load from the skills, and the hooks just report an error and carry on).

In Claude Code:
```
/plugin marketplace add mdhassan18/cube-lanes
/plugin install cube-lanes@cube-lanes
```
Or from a terminal:
```
claude plugin marketplace add mdhassan18/cube-lanes
claude plugin install cube-lanes@cube-lanes
```

## Use
| Command | What it does |
|---|---|
| `/cube-lanes:kickoff` | Set up a project: read the code, check tools, record the test baseline, ask your preferences, write a local project CLAUDE.md with a `## cube-lanes settings` block, and start the living handoff |
| `/cube-lanes:handoff` | Build the full handoff package (START-HERE.md with the exact resume prompt, a new-machine checklist, a dated archive) |
| `/cube-lanes:resume` | Continue from a handoff: compare with live git, re-run lost background work, report, and wait |
| `/cube-lanes:ship` | Rebase, test against the baseline, scan, commit in your format, push by your rules, watch CI, smoke-test |
| `/cube-lanes:status` | One progress report in the standard format |
| `/cube-lanes:lean` | Use less of your plan with the same tests and checks: cheaper models and lower effort where the risk allows |

### Project settings (written by kickoff, local only)
```
## cube-lanes settings
- start_gate: relaxed | strict
- updates: 30m | 60m | milestones
- models: default
- push_personal_branch: ask | free
- protected_branches: main, master
- attribution: none | claude
- banned_words: <comma list>
- base_branch: main
- test_command: <command>
- test_baseline: <counts and known failures>
- team_status: <path pattern or none>
- deadline: <when or none>
- notes: <anything else>
```
Precedence: a repo's own AGENTS.md/CLAUDE.md, then the project CLAUDE.md, then cube-lanes.

### The handoff package
`HANDOFF-PACKAGE/` sits at the project root and is added to `.git/info/exclude` automatically. It holds raw transcripts, so **share it only on purpose**. See [`plugins/cube-lanes/reference/HANDOFF-SPEC.md`](plugins/cube-lanes/reference/HANDOFF-SPEC.md).

## Customise
- Change the role → model table in `plugins/cube-lanes/reference/MODELS.md`.
- Company or team rules go in a separate add-on plugin, or in your projects' CLAUDE.md, so this plugin stays generic.

## Develop
```
node --test plugins/cube-lanes/test/*.test.mjs
claude plugin validate plugins/cube-lanes
```
After a change, bump `version` in `plugins/cube-lanes/.claude-plugin/plugin.json` and add a line to `CHANGELOG.md`.

## License
MIT © Mohammed Hassan
