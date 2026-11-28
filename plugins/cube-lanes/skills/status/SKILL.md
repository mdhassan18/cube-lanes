---
name: status
description: Give one progress report in the standard format - percent per lane and overall, done / in progress / blocked, time left against the deadline, what is verified live versus tests only, and the model and effort per active lane. Use when the user asks "status", "progress", "where are we", "how far", "update", on a timed update, or types /cube-lanes:status.
---

# Status report

Keep it short and exact. The rules for updates are in `CORE.md` (rule 5). Do not start work or ask questions to produce a report; use what you know, and run only cheap read-only checks (git status, CI run status, whether a background job is done).

## Gather
1. Lanes: list the active lanes from `HANDOFF-PACKAGE/HANDOFF.md` (Now, In flight) and from this session's task list and agents. A lane is one stream of work (a repo, a feature, a test run).
2. For each lane, a % complete. Base it on steps done out of steps planned, weighted by effort, not on a feeling. If you can't justify a number, say "about" and why.
3. Overall % across lanes, weighted by remaining effort.
4. Time: elapsed, estimated left, the `deadline` from the settings (or the user's). Say plainly: on track / at risk / late, and why.

## Format
```
Overall: NN%  |  Time left: ~Xh  |  Deadline: <when> (on track / at risk / late)

Lane            %    Model/effort     State
<lane>          NN%  <model> <effort> done / in progress / blocked: <one line>

Done:        <items, each marked  verified live | tests only | not checked>
In progress: <items and what each is doing now>
Blocked / needs you: <items, and exactly what is needed>
Corrections: <anything earlier reported that turned out wrong, stated plainly>
Next: <next step>
```
- Mark **every** done item as verified live, tests only, or not checked. Never claim a check you did not run.
- Include false alarms and mistakes of your own under Corrections.
- Model and effort: the ones actually used or planned for each active lane. Mention a change if one is proposed ("moving X to high: unknown cause").

## After
Update the **Now** section of `HANDOFF-PACKAGE/HANDOFF.md` (one paragraph: what we're doing, current step, overall %, time with time zone) and **In flight** if it changed. Skip this if the project has no handoff folder.

For timed updates (`updates` setting), the cadence is handled by a session cron or scheduled wakeup; this skill only writes the report. Cancel the cron when the work is done.
