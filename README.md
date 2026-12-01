# my-skills

Personal [Claude Code skills](https://docs.anthropic.com/en/docs/claude-code/skills) for software engineering workflows.

## Skills

| Skill | Description |
|-------|-------------|
| `tan:test-audit` | *Scheduled.* Audits a repo's test suite unattended: broken and flaky tests, ticking bombs, redundant or weak tests, missing tests on critical paths. Opens a PR with verified fixes and keeps one rolling `test-audit` issue of findings. |
| `tan:instrument` | Temporary runtime logging in code you run, in any common language. `inspect` mode narrates how data flows; `debug` mode proves a bug's root cause before fixing it. A CLI tracks every touched file and cleans up verifiably. |
| `tan:grill-me` | Stress-test a plan against the codebase's actual domain model. Challenges vague terminology, forces precise naming, cross-references claims against code, and surfaces contradictions. |
| `tan:logging-audit` | *Scheduled.* Audits a repo's logging unattended: wrong or miscalculated values, misleading logs, redundant and duplicate logs, traceability gaps. Finds which logs dashboards and monitors read, and changes those without breaking them. Opens a PR with verified fixes and keeps one rolling `logging-audit` issue. |
| `tan:learn` | Structured codebase learning with three modes: `--quick` (orient fast), standard (solid understanding with quizzes), and `--deep` (full mastery with Socratic challenges). |
| `tan:telemetry` | Read-only investigation of deployed systems through any company's observability platform (logs, traces, metrics, alerts, incidents, deploys). Platform adapters are committed (Datadog via `pup` included); per-company context and a memory of confirmed symptoms stay local and gitignored. |
| `tan:review-plan` | Interactive review of a plan, design doc, or spec before any code is written. |
| `tan:final-code-review` | Final review of the whole branch (including uncommitted work) before opening a PR: checks it against the ticket or spec, verifies serious findings, gives one verdict. |

Skills in `scheduled/` are built to run unattended (cron, Claude Desktop scheduled tasks) — see [scheduled/README.md](scheduled/README.md) for their rules and how to schedule them.

## Installation

Symlink each skill into your Claude Code skills directory:

```bash
for skill in /path/to/my-skills/tan:*/ /path/to/my-skills/scheduled/tan:*/; do
  ln -s "$skill" ~/.claude/skills/$(basename "$skill")
done
```

## Usage

Invoke any skill in Claude Code:

```
/tan:instrument [debug | inspect] [bug or flow]
/tan:learn [area] [--quick | --deep]
/tan:grill-me [plan or design to challenge]
/tan:test-audit [--full] [--dry-run]
/tan:logging-audit [--full] [--dry-run]
/tan:telemetry [question or investigation target]
/tan:final-code-review [ticket ID/URL or spec path]
```
