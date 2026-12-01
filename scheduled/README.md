# Scheduled skills

Skills here run unattended — from cron, a Claude Desktop scheduled task, or similar — with nobody watching. You can still run them by hand.

## Rules every scheduled skill follows

1. **Never ask a question.** Every decision has a written default. A question with nobody to answer stalls the run.
2. **Always leave a visible result** — a PR, an issue, or a one-line summary in the run's output. Never only "work done in a local branch".
3. **Safe to rerun.** A second run must not duplicate the first: check for the previous run's open PR or issue and build on it.
4. **Declare every command in `allowed-tools`.** An unapproved command can't be approved by anyone, so the run fails or stalls.
5. **Fail loudly.** When something blocks the run (no test command, missing auth, a dirty working tree), record why where the user will see it, and stop. Don't record the run as done.
6. **Never touch the default branch directly.** Work on a new branch; changes reach the default branch only through a PR the user merges.

## Running one on a schedule

**Use a dedicated clone, not your working copy.** A run checks out branches and pulls; doing that in the folder you're working in would fight with your own changes.

```bash
git clone <repo-url> ~/audits/<repo>
```

**cron** (macOS / Linux) — cron starts with a minimal environment, so run through a login shell to get `claude`, `gh`, and version managers like mise on the PATH:

```cron
# 07:00 on Mon, Wed, Fri
0 7 * * 1,3,5  /bin/zsh -lc 'cd ~/audits/<repo> && claude -p "/tan:test-audit"' >> ~/audits/<repo>.log 2>&1
```

Check `gh auth status` once in that shell: the run pushes branches and opens PRs as you.

If a skill reads an observability platform (`tan:logging-audit` reads dashboards through `tan:telemetry`'s adapters), put the platform's environment in the cron line — e.g. `export DD_SITE=datadoghq.com &&` before `cd` — so its commands start with the tool name and match the skill's `allowed-tools`.

**Security:** running a test suite executes the repo's code, and these skills are allowed to run test commands without asking. Schedule them only on repositories you trust.
