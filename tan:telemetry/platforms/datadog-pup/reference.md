# pup Command Reference

Every domain and the subcommands that only read (pup v0.23.0) — for finding commands. The rule for what may run is the allowlist in [adapter.md](adapter.md). For flags: `pup <domain> <subcommand> --help`. For the full machine-readable tree: `pup agent schema`.

| Domain | Command | Read-only subcommands |
|--------|---------|-----------------------|
| APM | `pup apm` | `services list/stats/operations/resources`, `dependencies list`, `entities list`, `flow-map` |
| Traces | `pup traces` | `search`, `aggregate` |
| Logs | `pup logs` | `search`, `list`, `query`, `aggregate`, `archives list`, `metrics list`, `restriction-queries list` |
| Monitors | `pup monitors` | `list`, `search`, `get` |
| Metrics | `pup metrics` | `query`, `search`, `list`, `metadata get`, `tags list` |
| SLOs | `pup slos` | `list`, `get`, `status` |
| Dashboards | `pup dashboards` | `list`, `get` |
| Error Tracking | `pup error-tracking` | `issues search`, `issues get` |
| CI/CD | `pup cicd` | `pipelines list/get`, `tests search/list/aggregate`, `events search/aggregate`, `flaky-tests search` |
| RUM | `pup rum` | `apps list`, `events`, `sessions list/search`, `heatmaps query`, `playlists list/get`, `metrics list/get` |
| Security | `pup security` | `signals list`, `findings search`, `rules list/get/bulk-export`, `risk-scores list`, `content-packs list` |
| Infrastructure | `pup infrastructure` | `hosts list/get` |
| Service Catalog | `pup service-catalog` | `list`, `get` |
| Events | `pup events` | `list`, `search`, `get` |
| Audit Logs | `pup audit-logs` | `list`, `search` |
| Incidents | `pup incidents` | `list`, `get`, `attachments list`, `handles list`, `postmortem-templates list/get`, `settings get` |
| Cases | `pup cases` | `search`, `get`, `projects list/get`, `projects notification-rules list` |
| Downtime | `pup downtime` | `list`, `get` |
| On-Call | `pup on-call` | `teams list/get`, `teams memberships list` |
| Investigations | `pup investigations` | `list`, `get` |
| Synthetics | `pup synthetics` | `tests list/get/search`, `suites list/get`, `locations list` |
| Network | `pup network` | `list`, `devices list`, `flows list` |
| Static Analysis | `pup static-analysis` | `ast list/get`, `sca list/get`, `coverage list/get`, `custom-rulesets list/get` |
| Code Coverage | `pup code-coverage` | `branch-summary`, `commit-summary` |
| Obs Pipelines | `pup obs-pipelines` | `list`, `get` |
| Cloud | `pup cloud` | `aws list`, `azure list`, `gcp list`, `oci products list`, `oci tenancies list/get` |
| Integrations | `pup integrations` | `jira accounts/templates list`, `pagerduty list`, `servicenow instances/assignment-groups/business-services/templates/users list`, `slack list`, `webhooks list` |
| Fleet | `pup fleet` | `agents list/get/versions`, `deployments list/get`, `schedules list/get` |
| Notebooks | `pup notebooks` | `list`, `get` |
| Scorecards | `pup scorecards` | `list`, `get` |
| Status Pages | `pup status-pages` | `pages list/get`, `components list/get`, `degradations list/get`, `third-party list` |
| Tags | `pup tags` | `list`, `get` |
| Data Governance | `pup data-governance` | `scanner rules list` |
| Organizations | `pup organizations` | `list`, `get` |
| Users | `pup users` | `list`, `get`, `roles list` |
| Cost | `pup cost` | `projected`, `by-org`, `attribution` |
| Usage | `pup usage` | `summary`, `hourly` |
| Misc | `pup misc` | `status`, `ip-ranges` |
| Utility | `pup` | `version`, `test`, `agent guide/schema`, `alias list`, `hamr connections get` |

Removed from this list because they change data despite their names: `cases move`, `cases jira link/unlink`, `fleet deployments configure/upgrade`. Also removed: `api-keys` and `app-keys`, which can print secret values.

## Global Flags

| Flag | Default | Purpose |
|------|---------|---------|
| `--output` | `json` | `json`, `table`, or `yaml` |
| `--agent` | `false` | Agent mode |
| `--yes` | `false` | **Never use** — skips confirmation on destructive operations |
