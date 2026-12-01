# my-skills

Personal [Claude Code skills](https://docs.anthropic.com/en/docs/claude-code/skills) for software engineering workflows.

## Skills

| Skill | Description |
|-------|-------------|
| `tan:audit-tests` | Audit test quality and coverage for any backend codebase. Detects coverage gaps, over-mocking, low-signal tests, drifted tests, and missing edge cases. Produces a prioritized report and optionally fixes top findings via PR. |
| `tan:debug` | Hypothesis-driven debugging with runtime log evidence. Spins up a local log server so both browser and server code write structured logs to a file the AI reads directly. Never fix without evidence. |
| `tan:instrument` | Temporary runtime logging in code you run, in any common language. `inspect` mode narrates how data flows; `debug` mode proves a bug's root cause before fixing it. A CLI tracks every touched file and cleans up verifiably. |
| `tan:grill-me` | Stress-test a plan against the codebase's actual domain model. Challenges vague terminology, forces precise naming, cross-references claims against code, and surfaces contradictions. |
| `tan:inspect` | Observe runtime data flow through a system for learning, testing, or verification. Instruments entry/transform/branch/exit points and produces a narrated data flow from actual runtime values. |
| `tan:learn` | Structured codebase learning with three modes: `--quick` (orient fast), standard (solid understanding with quizzes), and `--deep` (full mastery with Socratic challenges). |
| `tan:observe` | Query observability platforms (logs, traces, metrics, monitors, incidents) to investigate errors, performance issues, or system behavior. |
| `tan:review-plan` | Interactive review of a plan, design doc, or spec before any code is written. |
| `tan:final-code-review` | Final review of the whole branch (including uncommitted work) before opening a PR: checks it against the ticket or spec, verifies serious findings, gives one verdict. |

## Installation

Symlink each skill into your Claude Code skills directory:

```bash
for skill in /path/to/my-skills/tan:*/; do
  ln -s "$skill" ~/.claude/skills/$(basename "$skill")
done
```

## Usage

Invoke any skill in Claude Code:

```
/tan:debug [bug description]
/tan:inspect [area/flow to inspect]
/tan:instrument [debug | inspect] [bug or flow]
/tan:learn [area] [--quick | --deep]
/tan:grill-me [plan or design to challenge]
/tan:audit-tests [path/to/scope] [--report-only | --fix]
/tan:final-code-review [ticket ID/URL or spec path]
```
