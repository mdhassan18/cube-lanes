# Changelog

## 1.0.0 (2026-11-28)
First public release. It grew out of a private team plugin.
- A short core of rules loaded at session start, with the full rules in `reference/`.
- Model and effort chosen per task for the Planner, Executor, Builder and Lookup roles.
- Skills: kickoff, handoff, resume, ship, status, lean.
- Living handoff:
  - a snapshot after every turn, before compaction and at session end, running in the background;
  - it saves git state, raw transcripts, memory and the rules in force;
  - a new session detects the handoff and resumes from it.
- Guards that ask before pushing to protected branches, force-pushing, deleting outside the project, hard resets, and commits containing secrets or local-only files.
- Rules for runs with nobody there to answer: take defaults, hold outward steps, report.
