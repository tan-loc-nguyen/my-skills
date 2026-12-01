# Adapter: Datadog via pup

Tool: `pup` CLI — written against v0.23.0 (check with `pup --version`)
Full command list: [reference.md](reference.md). Discoveries not yet promoted here: [learnings.md](learnings.md).

## Setup and Auth

- Required environment: `DD_SITE` — the company's site from `context.md` (e.g. `datadoghq.com`, `datadoghq.eu`, `ap2.datadoghq.com`). **Always set it**: without it pup silently queries US1 and returns empty results that look like a wrong query.
- Auth check (prints no secrets):
  - OAuth: `DD_SITE=<site> pup auth status`
  - API + APP keys, needed for logs and error tracking: `[ -n "$DD_API_KEY" ] && [ -n "$DD_APP_KEY" ] && echo "keys set" || echo "keys missing"`
- When auth is stale: the user runs `DD_SITE=<site> pup auth login` (an interactive browser flow) — never run it yourself. Missing keys: the user sets them in their environment. Don't continue with stale auth.
- Auth gotchas — some commands need API + APP keys (`DD_API_KEY`, `DD_APP_KEY` in the user's environment) instead of OAuth:

| Commands | OAuth | API + APP keys |
|----------|-------|----------------|
| `logs search` / `query` / `list` / `aggregate` | Unreliable | Required |
| `error-tracking issues` | 403 | Required |
| Everything else | Works | Works |

## Read-Only Allowlist

Run a `pup` command only if its last subcommand — the last word before arguments and flags, e.g. `get` in `pup incidents get <ID>` — is one of:
`list`, `get`, `search`, `query`, `aggregate`, `status`, `stats`, `events`, `operations`, `resources`, `dependencies`, `entities`, `flow-map`, `versions`, `summary`, `hourly`, `projected`, `by-org`, `attribution`, `branch-summary`, `commit-summary`, `bulk-export`, `guide`, `schema`, `version`, `test`, `ip-ranges`

Also allowed: `pup auth status`, and `--help` on anything. This list is the rule; [reference.md](reference.md) is only for finding commands.

Never:
- Any other subcommand — in particular `create`, `update`, `delete`, `set`, `import`, `add`, `remove`, `archive`, `unarchive`, `assign`, `cancel`, `trigger`, `submit`, `send`, `activate`, `deactivate`, `patch`, and these innocent-sounding writes: `cases move`, `cases jira link` / `unlink`, `fleet deployments configure` / `upgrade`, `fleet schedules trigger`, `investigations trigger`.
- `pup api-keys …` and `pup app-keys …` — any subcommand; they can print secret values.
- `pup auth login` — the user runs it.
- The global `--yes` flag (skips confirmation on destructive operations).

## Time Ranges

`--from` / `--to` exist only on commands that support them — check `pup <command> --help`.

| Format | Examples |
|--------|----------|
| Relative | `5s`, `30m`, `1h`, `4h`, `1d`, `7d`, `1w`, `30d`, `5min`, `2hours` |
| Absolute | `2026-01-01T00:00:00Z`, or Unix ms `1704067200000` |
| Window | `--from=7d --to=1d` (7 days ago until 1 day ago) |

Default to `--from=1h`. `30d` on log aggregation takes 45+ seconds — use `7d` windows instead.

## Recipes

Replace `<svc>` and `<env>` with names from the company's `context.md`. Output is JSON by default.

### Active alerts for a service
```bash
pup monitors search --query="<svc>" --per-page=10
pup monitors list --name="<svc>" --tags="env:<env>" --limit=50
```

### Errors grouped by message
Service unknown? Find the top offenders first:
```bash
pup logs aggregate --query="status:error" --compute=count --group-by=service --from=1h --limit=20
```
Then, for one service:
```bash
pup logs aggregate --query="service:<svc> status:error" --compute=count --group-by=@message --from=1h --limit=20
```
Other useful groupings: `--group-by=@http.url_details.path`, `@http.status_code`, `host`.
Before vs after a deploy: run it twice with `--from` / `--to` windows on each side of the deploy time.

### Example log entries for one error
```bash
pup logs search --query="service:<svc> status:error \"<message text>\"" --from=1h --limit=5
```
Excluding health checks: add `-@http.url_details.path:"/health"`.

### Error traces
```bash
pup traces search --query="service:<svc> @http.status_code:>=500 env:<env>" --from=1h --limit=10
pup traces aggregate --query="@http.status_code:>=500 env:<env>" --compute=count --group-by=service --from=1h
```
External calls failing: `pup traces search --query="service:<svc> @span.kind:client @http.status_code:>=500" --from=1h --limit=10`

### Latency percentiles by endpoint
```bash
pup traces aggregate --query="service:<svc> env:<env>" --compute="percentile(@duration,99)" --group-by=resource_name --from=1h
```
Results are in **nanoseconds**. Before vs after a deploy: run it for a `--from` / `--to` window on each side of the deploy time.

### Slow traces above a threshold
```bash
pup traces search --query="service:<svc> @duration:>5s env:<env>" --from=1h --limit=10
```
Slow database calls: databases often appear as their own service (e.g. `<svc>-postgres` — check the service list): `pup traces search --query="service:<svc>-postgres @duration:>1s" --from=1h --limit=10`

### A metric over time
```bash
pup metrics query --query="avg:system.cpu.user{env:<env>,service:<svc>} by {host}" --from=1h
pup metrics query --query="sum:trace.<framework>.request.errors{env:<env>,service:<svc>}" --from=1h
```
Finding metric names: `pup metrics search --query="metrics:trace.<framework>"`, `pup metrics tags list <metric>`.

### Dependencies of a service
```bash
pup apm dependencies list --env=<env>
pup apm services stats --env=<env> --from=1h
```
`dependencies list` isn't filtered by service — look for `<svc>` in the output; check `--help` for a time flag.

### Recent deploys
```bash
pup events search --query="sources:deploy" --from=1d
pup cicd pipelines list --pipeline-name="<deploy pipeline name from context.md>" --from=1d
```

### Incidents: list and details
```bash
pup incidents list --limit=20
pup incidents get <INCIDENT_ID>
pup investigations list --monitor-id=<MONITOR_ID>
```
The incident details list its linked monitors; `investigations list` needs one of their IDs.

### SLO status
```bash
pup slos list
pup slos status <SLO_ID> --from=1d
```

### Security signals and audit logs
```bash
pup security signals list --query="status:critical" --from=24h
pup security findings search --query="status:failed" --limit=50
pup security risk-scores list --query="severity:critical"
pup audit-logs search --query="@evt.name:user.login" --from=1d --limit=100
```

### Other recipes
```bash
pup rum events --from=1h --limit=50                                        # frontend errors
pup cicd events search --query="@ci.status:error" --from=1d --limit=20      # failed pipelines
pup cicd flaky-tests search --query="service:<svc>" --limit=20 --include-history
```

## Query Syntax

| Domain | Syntax | Example |
|--------|--------|---------|
| Logs | `service:<name> status:<level> @attr:value` | `service:<svc> status:error @http.method:POST` |
| Traces | `service:<name> resource_name:<path> @duration:>5s` | `service:<svc> resource_name:"POST /api/orders"` |
| Metrics | `<agg>:<metric>{<filter>} by {<group>}` | `avg:system.mem.used{env:<env>} by {host}` |
| Events | `sources:<src> tags:<tag>` | `sources:deploy tags:env:<env>` |
| RUM | `@type:error @view.url_path:<path>` | `@type:error @view.url_path:/checkout` |
| Security | `source:<src> status:<level>` | `source:cloudtrail status:critical` |

Log operators: `AND` / `OR` / `NOT` (uppercase), `-field:value` negation, `"exact phrase"`, `*` wildcard. Reserved attributes take no `@`: `status`, `service`, `host`, `source`, `message`; custom attributes need `@`.

## Gotchas

- **Span durations are nanoseconds** — in APM stats and in trace aggregate results: 1 ms = `1000000`, 1 s = `1000000000`. Only trace *search filters* accept shorthand (`@duration:>5s`, `500ms`).
- **Metrics queries need an aggregation prefix**: `avg:`, `sum:`, `min:`, `max:`, or `count:` — a bare metric name fails.
- **`--from`, `--to`, `--limit` are not global.** `apm services stats` / `list` accept only `--env`, `--from`, `--to`, `--primary-tag`. Only `--output`, `--agent`, `--yes` are global.
- **`logs search` caps at 1000 results** — count with `logs aggregate` instead.
- **`logs search` JSON is wrapped**: entries are under `.data[]`, not the top level.
- **`error-tracking issues search`** returns 400 without a track or persona context — add a service filter.
- **`apm services stats` lists only services with traffic** in the window — use `service-catalog list` for all registered services.
