# Roles, models and effort: chosen per task, never fixed

Pick the **model** and the **effort** fresh for every task, plan step and agent. Base the choice on what that task actually needs, not on habit. A role says what kind of work it is; it does not fix the effort.

## Default role → model (change this table when new models come out; a project can override it under `models:` in its settings)
| Role | Kind of work | Model today |
|---|---|---|
| Planner | Plans, designs, reviews of plans, hard trade-offs | Fable (`claude-fable-5-2`) |
| Executor | Risky building: auth, data and migrations, concurrency, public contracts, anything hard to undo | Opus (`claude-opus-5-5`) |
| Builder | Implementing, testing, investigating, checking | Sonnet (`claude-sonnet-5-5`) |
| Lookup | Single facts, doc questions, finding files, mechanical edits | Haiku (`claude-haiku-5-5`) |

## Choosing the model for one task
- Use the **cheapest model that will do the task right the first time**. Redoing work costs more than a stronger model would have.
- Move **up** a model for any of these:
  - high risk (hard to undo, touches production, security, money, personal data);
  - several systems or repos involved;
  - an unknown cause;
  - a previous attempt failed;
  - the user said it matters.
- Move **down** a model when the task is mechanical, has a clear recipe, or is easy to verify (formatting, renames, copying a pattern, running tests, collecting facts).
- A planning step can be small (a Builder or Lookup can plan a two-line fix). A building step can be hard (a Planner-level model can build a tricky algorithm). The role names the work; the task decides the model.
- If a model isn't available on the account: use the next one up and say so once.

## Choosing the effort for one task (low / medium / high / xhigh / max)
| Effort | When |
|---|---|
| low | Mechanical, a known recipe, quick to verify: lookups, renames, formatting, running commands, reading logs |
| medium | Normal work: features with a clear spec, normal bugs, tests, reviews of small diffs (the default) |
| high | Unknown cause, cross-repo or cross-system, security or data risk, large ports, a design with real trade-offs, after one failed attempt |
| xhigh / max | Only when the user asks for it, or for a critical, irreversible decision after high effort already fell short. Say why. |

- Set effort per agent and per step. Planning a small change is low; building a dangerous one is high.
- Lower the effort once the hard part is solved and the rest is routine. Raise it when surprises show up.
- Don't use high effort to make up for a vague brief. Fix the brief instead.
- In plans and updates, show the model and effort chosen for each step, so the user can change them.

## Lean mode
Same rules with the bar shifted down:
- Builder-level models and low/medium effort wherever the risk allows.
- Executor at medium only for the risky parts.
- No Planner for small work.
- Same tests and checks.
