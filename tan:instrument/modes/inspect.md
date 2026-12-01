# Inspect Mode

Observation, not fixing: map how data actually moves through an area, using real runtime values. If you notice a bug along the way, tell the user and offer to switch to debug mode.

## Step 1: Scope and Map the Flow

Read the target from `$ARGUMENTS` or the conversation: which area or flow, and why (learning, testing, verifying a value).

Explore the code first, then present the flow:

```
Flow: [name]
1. Entry:     [where data enters]  → shape: [what it looks like]
2. Transform: [where it changes]   → shape: [new shape]
3. Branch:    [where it splits]    → condition: [what decides the path]
4. Exit:      [where it leaves]    → shape: [final shape]

I'll instrument these points. Sound right, or should I adjust?
```

## Step 2: Instrument

One log per flow point, with `tag` set to the point: `entry`, `transform`, `branch`, `exit`.
- **Entry:** function parameters, request bodies, event payloads
- **Transform:** results after mapping, parsing, enriching
- **Branch:** the condition's value and the path taken
- **Exit:** return values, DB payloads, API responses, rendered props

Then tell the user:

```
Instrumentation added at [N] points.
Trigger the flow by:
1. [step]
2. [step]
Tell me when you're done — I'll read the data.
```

## Step 3: Read and Narrate

Read `.claude/instrument/log.ndjson` and tell the story of the data, not a dump of the log:

```
## Data Flow: [name]

### 1. Entry — `BookingService.ts:45`
Data arrives as: [captured data]

### 2. Transform — `BookingService.ts:72`
After [what happened], it becomes: [data]
Changed: [what differs from the previous point]

### 3. Branch — `BookingService.ts:88`
Condition: [actual value] → took [path]

### 4. Exit — `BookingService.ts:105`
Final data: [data]

### Summary
[2-3 sentences: entered as X, transformed by Y, left as Z. Key insight: …]
```

## Step 4: Discuss

Ask what surprised them, and whether to try another path or zoom into a step. To re-inspect: adjust the instrumentation (track any new file first), or label a fresh run with `run <label>` and ask them to trigger it again.

## Step 5: Clean Up

Follow Cleanup in SKILL.md. In inspect mode every file must come back exactly as it was — cleanup checks this against the saved originals.
