---
name: tan:final-code-review
description: Use before opening a pull request, to review everything on the current branch (committed and uncommitted) against the default branch.
argument-hint: "[ticket ID/URL or spec path]"
disable-model-invocation: true
---

# Final Code Review

The last review before opening a PR. Reviews the whole branch — commits, uncommitted edits, and new untracked files — against the default branch, checks it against the ticket or spec it was meant to implement, verifies every serious finding, and gives one verdict.

## Critical Rules

- **Review the change in context, not the diff in isolation.** Every reviewer reads surrounding code, traces callers/callees, and checks existing tests before assessing.
- **Skip dimensions that don't apply.** Don't review performance on a README change.
- **Only report what this branch introduces.** Pre-existing problems are out of scope unless the change makes them worse.
- **Every Critical and Important finding is verified before it reaches the report.**
- **Shared severity rubric.** "Critical" means the same thing in every dimension.
- **One unified verdict.** The user gets one report, not one per dimension.
- **Report only.** Don't fix anything unless the user asks.

## Phase 0: Gather the Change

```bash
# Default branch (falls back to gh when origin/HEAD isn't set)
DEFAULT=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null | sed 's|^origin/||')
[ -z "$DEFAULT" ] && DEFAULT=$(gh repo view --json defaultBranchRef --jq .defaultBranchRef.name)

git fetch origin "$DEFAULT" --quiet
BASE=$(git merge-base "origin/$DEFAULT" HEAD) && echo "$BASE"

git log --oneline "$BASE"..HEAD           # commits on this branch
git diff "$BASE"                          # committed + uncommitted changes to tracked files
git ls-files --others --exclude-standard  # new files not yet added — part of the change too
git status --short
```

Shell variables don't persist between commands: once you have the base SHA, use it literally in later commands and in every reviewer prompt.

Stop with a one-line message if:
- The current branch is the default branch → "You're on `<default>` — create a branch first."
- There are no commits, no diff, and no untracked files → "Nothing to review."

Uncommitted and untracked files are reviewed like everything else; the report reminds the user to commit them.

## Phase 1: Find the Intent and the Standards

### Intent — what was this branch supposed to do?

Use the first source that exists:
1. `$ARGUMENTS` — a ticket ID/URL or a spec path.
2. A ticket ID in the branch name or commit messages (`ABC-123`, `#45`).
3. A superpowers spec or plan: `docs/superpowers/specs/*-design.md`, `docs/superpowers/plans/*.md`. Prefer files added or changed on this branch, then names matching the branch or feature.

Fetch a ticket with whatever is available: `gh issue view <n>` for GitHub issues, a connected tracker tool for Jira, Linear, and others. If it can't be fetched, ask the user to paste the ticket's description.

If no source is found, ask once. If there truly is none, skip the Intent dimension and say so in the report.

### Standards — what rules must it follow?

Collect every relevant CLAUDE.md: the repo root's, and any in a directory containing a changed file. Then ask, in the same message as the intent question if there is one:

> **Any docs, architecture patterns, or conventions this branch must strictly follow?**
> (an ADR, a CONTEXT.md, a coding standard)
>
> If none, I'll use CLAUDE.md and the codebase's existing patterns.

Every reviewer gets the intent source and all standards as mandatory reference.

## Phase 2: Triage

Size the change first:

| Size | Behavior |
|------|----------|
| **Small** (1-3 files, <100 lines) | Skip triage confirmation, dispatch directly |
| **Medium** (4-15 files, 100-500 lines) | Show triage, wait for OK |
| **Large** (>15 files or >500 lines) | Say review quality drops with size and suggest splitting before opening the PR — it's cheapest now. Proceed if the user confirms. |

Show which dimensions apply:

```
Dimensions for this branch:
  ✅ Intent & Requirements — ticket ABC-123 found
  ✅ Logic & Edge Cases — business logic changes in src/api/v2/controllers/
  ✅ Code Quality — 12 files changed
  ✅ Test Coverage — logic changes but no new tests
  ⬚ Architecture & Refactoring — no moves, extractions, or pattern changes
  ⬚ Performance & Reliability — no DB queries, loops, caching, or concurrency changes
  ⬚ Observability & Ops — no log/metric/dashboard changes
  ⬚ Integration Contracts — no external API or consumer-facing changes

Proceeding with 4 active dimensions. OK?
```

### Triage Signals

| Signal | Activate |
|--------|----------|
| A ticket or spec was found in Phase 1 | Intent & Requirements |
| Controller, service, handler, middleware logic changes | Logic & Edge Cases |
| File moves, extractions, renames, shared code, pattern changes | Architecture & Refactoring |
| Any code change | Code Quality |
| DB queries, loops, caching, concurrency, timeouts, connection mgmt | Performance & Reliability |
| Log statements, metrics, dashboard JSON, monitor configs, domain/action strings | Observability & Ops |
| External API calls, schema changes, tool definitions, consumer-facing contracts, SSE events | Integration Contracts |
| Test file changes, OR logic changes without corresponding test changes | Test Coverage |

If the user named docs or patterns in Phase 1, **Architecture & Refactoring** is always active.

## Phase 3: Dispatch Reviewers

Dispatch one reviewer agent per active dimension, **in parallel**. Each receives:

1. The base SHA, the commit list, the diff command, and the list of untracked files
2. The intent source and the standards from Phase 1
3. The severity rubric, context expansion instructions, and applicability gate (below)
4. Its dimension checklist
5. The output format

### Context Expansion (all reviewers)

> You are reviewing a change, not a diff. The diff shows WHAT changed; your job is to judge WHETHER it is correct, which requires the surrounding code. The working tree is the branch under review, so read files directly from disk. Untracked files are new files in this change — read them in full.
>
> For every changed function or module:
> 1. **Read the full file** — not just the diff hunks.
> 2. **Trace callers** — grep for the function name to see how the changed code is used.
> 3. **Trace callees** — read the functions and services the changed code calls.
> 4. **Check adjacent code** — other functions in the same module that share state or run in sequence.
> 5. **Read related tests** — even unchanged ones, for intended behavior and invariants.
> 6. **Check consumers** — if a signature, return type, or contract changed, find who depends on it.
>
> Only then assess whether the change is correct, safe, and complete.

### Shared Severity Rubric

| Severity | Definition | Examples |
|----------|-----------|---------|
| **Critical** | Bug, data loss, security vulnerability, broken functionality, silent behavioral change, missing or wrongly implemented requirement | Wrong return value, missing auth check, SQL injection, mutation without validation, acceptance criterion not met |
| **Important** | Will cause problems but not immediately dangerous | Missing error handling, poor error messages, test gaps on critical paths, unclear naming in a public API, unrequested behavior that changes what users see |
| **Minor** | Improvement opportunity, no user-facing risk | Naming, minor duplication, optimization, style, comment cleanup |

### Applicability Gate (all reviewers)

> Does your dimension genuinely apply to this change? If there is nothing meaningful to review, report `**[Dimension]: N/A** — [one-line reason]` and stop. Do not manufacture findings.

### Dimension Checklists

#### 1. Intent & Requirements
- Requirements the ticket or spec asks for that are missing or partial — quote the requirement.
- Requirements that look implemented but where the implementation looks wrong.
- Behavior nobody asked for (scope creep).
- Acceptance criteria that no test covers.

#### 2. Logic & Edge Cases
- Are all input paths validated? What happens with null, undefined, empty, zero, negative?
- Do happy paths produce correct output? Trace the data through the change.
- Do sad paths fail gracefully with useful error signals?
- Boundary conditions: off-by-one, empty collections, max/min values, concurrent access.
- Implicit assumptions about data shape that real production data could break.

#### 3. Architecture & Refactoring
- Does the code follow the project's documented architecture patterns?
- File structure conventions — are new files in the right place?
- When extracting shared code, are there silent behavioral changes?
- Is old behavior preserved, or intentionally changed with justification?
- Are abstraction boundaries clean? Does each module have one clear responsibility?
- Do READMEs or architecture docs need updating?

#### 4. Code Quality
- Duplication — is code copied that should be shared?
- Null/undefined consistency — mixed patterns in the same flow?
- Naming — do names describe behavior? Consistent with the codebase?
- Unused parameters, dead code, leftover debug statements.
- Could a new team member understand this without extra context?

#### 5. Performance & Reliability
- Timeouts — are external calls bounded?
- Concurrency safety — shared mutable state, race conditions.
- Connection/resource management — are resources cleaned up?
- Memory pressure — large objects in loops, unbounded collections.
- N+1 queries, missing indexes, unnecessary data fetching.

#### 6. Observability & Ops
- Are log statements added/updated for new code paths?
- Do domain/action strings match project logging conventions?
- Are metrics captured for new operations?
- Dashboard and monitor updates if the change introduces new failure modes.
- Could an on-call engineer diagnose a failure in this code from logs alone?

#### 7. Integration Contracts
- Does the schema meet external API requirements?
- Are tool/function descriptions clear enough to prevent misuse?
- Is output size within acceptable bounds for consumers?
- Does the frontend/caller know about this change?
- Backward compatibility — does this break existing consumers?
- Are new dependencies pinned and justified?

#### 8. Test Coverage
- Are the edge cases from the Logic dimension tested?
- Are refactoring regressions covered?
- Do new tests assert behavior, not implementation?
- If logic changed but no tests changed — flag it.
- List remaining gaps explicitly.

### Reviewer Output Format

```markdown
## [Dimension Name]

### Critical
- **[title]** — `file:line`
  What: [what's wrong]
  Scenario: [the concrete input or state that triggers it, and what goes wrong — for Intent findings, quote the requirement]
  Fix: [how to fix]

### Important
- ...

### Minor
- ...

### Strengths
- [What's well done in this dimension]
```

## Phase 4: Verify

For each Critical and Important finding, dispatch a fresh verifier agent, in parallel. Give it the finding, the base SHA, and the intent and standards sources. Its job is to check the finding against the code — reading it, and running a test or a tiny script when that's cheap — and return one of:

- **CONFIRMED** — real as described (it may adjust the severity, with a reason)
- **REJECTED** — not real, with the reason
- **UNSURE** — couldn't settle it, with what's missing

With more than 10 Critical and Important findings, group them by file: one verifier per file. Minor findings are not verified.

## Phase 5: Synthesize

Do this yourself, from the reviewer reports and verifier results:

1. **Deduplicate** — when two reviewers flagged the same issue, keep the sharper finding and note which dimensions agreed.
2. **Resolve conflicts** — when reviewers disagree ("add logging" vs "too verbose"), make a judgment call and explain it.
3. **Rank** — by severity, then by business impact within a severity.
4. **Check completeness** — list changed files that no reviewer looked at.
5. **Pick the verdict:**

| Verdict | When |
|---------|------|
| **Rework** | A confirmed Critical that needs a design change, not a local fix |
| **Fix first** | Any other confirmed Critical |
| **Ready to open** | No confirmed Critical (Important findings are listed but don't block) |

### Final Report Format

```markdown
## Final Code Review: [branch]
Base: [default branch] @ [short SHA] | Commits: [N] | Intent: [ticket/spec, or "none found"]

### Verdict: [Ready to open | Fix first | Rework]
[One sentence on why]

### Critical (fix before opening)
1. [finding] — `file:line` — [dimension]
   [one-line scenario + fix]

### Important (should fix)
1. ...

### Minor (nice to have)
1. ...

### Intent Coverage
- [requirement] — done / partial / missing

### Unverified
- [UNSURE findings, with what the verifier couldn't settle]
- Rejected by verification: [N] (listed on request)

### Before You Open the PR
- [uncommitted or untracked files to commit, if any]

### Skipped Dimensions
- [dimension]: [why]

### Strengths
- [What's well done — be specific, cite files]

### Reviewed Files
[each changed file and which dimensions reviewed it]
```

Omit sections that would be empty. Stop after the report.
