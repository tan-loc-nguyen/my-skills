# Debug Mode

Strict, evidence-first debugging: **no fix without log evidence.** For bugs that need the user to reproduce them — clicking through the app, real data, a particular device. If you can reproduce the bug yourself (a failing test, a CLI error), say so: plain root-cause debugging is faster there.

## Step 1: Understand the Bug

Read it from `$ARGUMENTS` or the conversation. If unclear, ask: expected vs actual behavior? Reproduction steps? When did it start?

## Step 2: Hypotheses

Write **3-5 specific, falsifiable hypotheses**, each from a different angle (data, timing, state, environment, an edge case). Label them A, B, C…

```
A: [specific, falsifiable statement]
B: [a different root cause]
C: [edge case / timing / data-flow angle]
```

Logs only observe — they change nothing — so test all hypotheses in one round. Every round costs the user a reproduction.

## Step 3: Instrument

Add **3-8 log calls**, each tagged with the hypothesis it tests. Place them at:
- function entry/exit — parameters and return values
- before/after mutations — state snapshots
- branches — which path ran
- the suspected failure point — values at that line

Then tell the user:

```
Instrumentation added. Please reproduce the bug now:
1. [step]
2. [step]
3. [step — where the bug should appear]
Tell me when you're done — I'll read the logs.
```

## Step 4: Analyze

Read `.claude/instrument/log.ndjson` and judge every hypothesis:

```
A: CONFIRMED / REJECTED / INCONCLUSIVE
   Evidence: [quote the entries and values]
```

- Inconclusive → refine the logs, back to Step 3.
- All rejected → new hypotheses from what the logs showed, back to Step 2.

## Step 5: Regression Test

If the bug can be captured in an automated test, write the test now and run it: it must fail, for the reason the logs proved. If it can't be captured (pure UI timing, a real device), say why in one line.

The test is part of the fix — no markers around it.

## Step 6: Fix

```
Root cause: [what the logs proved]
Evidence:   [the entries that prove it]
Fix:        [the change]
```

Apply the fix. Fix lines never go inside markers. Leave the instrumentation in place.

## Step 7: Verify

1. Run `run post-fix`.
2. Ask the user to reproduce the original scenario again.
3. Compare entries from `"run":"initial"` and `"run":"post-fix"`, and run the regression test:

```
Before: [entry showing the problem]
After:  [entry showing correct behavior]
Test:   [passes]
Verdict: FIXED / NOT FIXED
```

**NOT FIXED:** count your fix attempts.
- Fewer than 3 → back to Step 2 with what the post-fix run showed.
- **3 failed fixes → stop.** Each fix revealing a new problem elsewhere points at the design, not one more hypothesis. Tell the user and discuss the approach before a fourth attempt.

## Step 8: Clean Up and Summarize

Follow Cleanup in SKILL.md. Then:

```
Bug:        [one line]
Root cause: [what was actually wrong]
Fix:        [what changed]
Evidence:   [the key entries]
Test:       [the regression test, or why there isn't one]
```

## When Things Drift

| Situation | Do this |
|-----------|---------|
| The user wants to skip straight to a fix | Explain that one reproduction round is cheaper than a wrong fix; if they insist, it's their call |
| You find more than one bug | Fix the reported one first; list the others for afterwards |
| The session is abandoned midway | Still run cleanup |
