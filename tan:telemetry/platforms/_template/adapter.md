# Adapter: <Platform> via <tool>

<!-- Copy to platforms/<tool-name>/adapter.md and fill every section. No company names, internal services, or hosts — those go in companies/<company>/. -->

Tool: <CLI name, or MCP server name> — written against: <version>
Docs: <link>
Availability check: <`command -v <tool>` for a CLI; for MCP, the server's tools appear in the tool list>

## Setup and Auth

- Auth model: <CLI login / environment keys / handled by the MCP client>
- Required settings: <what context.md's "Platform settings" must hold: site, region, account ID, URL, profile, log groups…>
- Auth check: `<command that confirms valid credentials without changing anything — and without printing secrets>`
- When auth is stale: <the login command the user runs>
- Auth gotchas: <commands needing a different auth method, etc.>

## Read-Only Allowlist

Matching rule: <how a command is checked — e.g. its last subcommand, or an exact MCP tool name>

Run a command only if it matches this list:
- <verbs or exact subcommands that only read: list, get, search, query, …>

Operations that only start a read query and return its results are reads — allowlist them by exact name.

Never:
- Anything that creates, changes, deletes, sends, or triggers — including <tool-specific innocent-sounding writes>
- Anything that can print secrets (key management)
- <auto-confirm flags, e.g. --yes / --force>

A command not on the list isn't run — tell the user instead.

## Time Ranges

<syntax for relative and absolute ranges; which commands accept them; the default to use (narrow)>

## Cost

<whether queries are billed or throttled by data scanned or by call count, and how to keep them cheap>

## Recipes

Each recipe answers one question the workflows in SKILL.md ask: a command, or an MCP tool call with its arguments. Mark any the platform can't answer as "not available".

### Active alerts for a service
### Errors grouped by message
### Example log entries for one error
### Error traces
### Latency percentiles by endpoint
### Slow traces above a threshold
### A metric over time
### Dependencies of a service
### Recent deploys
### Incidents: list and details
### SLO status
### Security signals and audit logs
### Other recipes
<optional: anything else worth having at hand>

## Query Syntax

<a compact reference: filters, operators, attributes, units>

## Gotchas

<things that look like wrong queries but aren't: units, defaults, result caps, output shapes>
