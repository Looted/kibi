# @getkibi/opencode

OpenCode plugin for Kibi, the requirements framework for AI coding agents.

`@getkibi/opencode` is optional. It provides OpenCode-specific guidance, startup UX,
background sync/check maintenance and, on OpenCode v1 and 2.x, the decision hooks the
other Kibi host plugins run (stated-rule capture with a `kb_record` template, a
one-time stop before an edit of code that implements a firm requirement, and a
capture or signoff request when a session goes idle), but it does not ship a replacement `kibi`
CLI or `@getkibi/mcp` server binary. Install and configure the base `@getkibi/cli`,
`@getkibi/mcp`, and `@getkibi/core` packages in the project first; add this plugin only
when you want OpenCode-specific behavior.

## Installation

```bash
npm install @getkibi/opencode
```

`@opentui/core`, which only the terminal-UI signoff card uses, is an optional
dependency: npm skips it on a Node version older than 26.4 (OpenCode runs on
Bun and installs it), so the install prints no engine warning.

Or via OpenCode's plugin system in `opencode.json`:

```json
{
  "plugin": ["@getkibi/opencode"]
}
```

By default, the plugin checks npm on OpenCode startup and refreshes only the
cached `@getkibi/opencode` plugin package when a newer version is available. The
base `@getkibi/cli`, `@getkibi/mcp`, and `@getkibi/core` project dependencies are never
updated by this plugin updater.

A `plugin` entry is always installed from the npm registry into OpenCode's own
cache (`~/.cache/opencode/`), never from the project's `node_modules`, so
`"@getkibi/opencode"` loads the latest published version even when the project
installed another one.

Use an exact semver entry when you want a fixed published version, for example
the one in your `package.json`:

```json
{
  "plugin": ["@getkibi/opencode@<version>"]
}
```

Exact semver pins are respected: the updater will notify that a newer plugin is
available, but it will not replace the pinned version until you change the
plugin array. Dist-tags such as `@getkibi/opencode@latest` remain auto-updatable.

### Load the project's installed version

To run the `@getkibi/opencode` your project installed (a release candidate, a
local build, or a version npm does not have), load it as a local plugin.
OpenCode loads every `.js` or `.ts` file in the project's `.opencode/plugins/`
directory at startup. Add `.opencode/plugins/kibi.js`:

```js
// Loads the @getkibi/opencode installed in this project's node_modules.
export { default } from "../../node_modules/@getkibi/opencode/dist/index.js";
```

Then remove `@getkibi/opencode` from the `plugin` array, or OpenCode loads both
copies. On OpenCode 1.x a `file://` path in the `plugin` array does not load
the package. The local file is not auto-updated: it follows the project's
`npm install`.

**OpenCode 2.x:** the config key is `plugins` (`plugin` is deprecated), and a
directory entry is valid there. The re-export file above works in the project
directory, but a session in a git worktree (`opencode run -w`, or a worktree
OpenCode creates) runs in a directory without `node_modules`, so the relative
re-export loads nothing, with no error. Use an absolute directory entry
instead, which loads in a worktree too:

```json
{ "plugins": ["/absolute/path/to/project/node_modules/@getkibi/opencode"] }
```

Configure the MCP server separately with the project-local `@getkibi/mcp` binary.
The plugin may run internal maintenance commands such as `kibi sync` and
`kibi check`, so the project-local `kibi` CLI should resolve from the OpenCode
process environment.

## Kilo Code

Kilo Code CLI loads this plugin too. Install it in the project and re-export it
from `.kilo/plugin/kibi.js` (Kilo does not read `.opencode/plugins/`):

```js
export { default } from "../../node_modules/@getkibi/opencode/dist/index.js";
```

Register the MCP server under `mcp` in `kilo.json`, in the same shape as above.
A `"plugin": ["@getkibi/opencode"]` entry loads the hooks as well, but Kilo
refuses the skill files it installs outside the project; `kb_skills` still loads
them. For such an entry the updater only says that a newer version exists.

## Features

### Smart Enforcement

The plugin now uses a posture-aware, low-token smart-enforcement model before emitting any guidance:

- **Repo posture detection**: distinguishes `root_active`, `root_partial`, `root_uninitialized`, `vendored_only`, and `hybrid_root_plus_vendored`
- **Risk classification**: separates `safe_docs_only`, `safe_test_only`, `kb_doc_structural`, `req_policy_candidate`, `behavior_candidate`, `traceability_candidate`, and `manual_kb_edit`
- **Source-linked Kibi links**: risky code edits (`behavior_candidate`, `traceability_candidate`) prepend a concise list of existing Kibi links (e.g., `- Existing Kibi links: REQ-cli-gc, REQ-cli-check`) when 1-3 concrete source-linked KB hits are found in `.kb/symbols.yaml`. Skip on cache hit. When the lead requirement is current, one more bullet says what it must keep true (one linked fact) and the decision behind it (its ADR), built with the same `@getkibi/agent-core/snippets` grounding as the Claude Code, Cursor, Codex, and ZCode hooks; a superseded or retired requirement gets no such bullet.
- **Opt-in tool telemetry**: with `KIBI_DIAGNOSTIC_MODE=1`, the `tool.execute.after` hook appends `interface: "hook"` rows with `host: "opencode"` to `.kb/usage.log` for `kb_search`/`kb_query` and other Kibi calls (MCP tools such as `kibi_kb_search`, or `kibi <route>` in bash) and for edited files with the requirements they implement, keyed by the OpenCode session id. `kibi usage-metrics` reads them for the `lookup_before_first_edit` metric. Nothing is written without the variable.
- **Start-task risky cue**: authoritative risky edits also add a compact Kibi context cue so agents can start with explicit source-linked guidance before acting, while staying inside the same single prompt block and token budget.
- **Effective mode gating**: `advisory` (default) never blocks; `strict` escalates checks and reminders for `root_active` and `hybrid_root_plus_vendored` postures when `requireRootKbForStrict` is enabled; `hard` fails closed for authoritative roots and linked git worktrees, injecting capability-based recovery steps until the Kibi checkpoint passes. `maintenanceDegraded` overrides everything back to `advisory`.
- **Low-token prompt policy**: docs-only and test-only edits avoid unnecessary discovery prompts; vendored-only repos suppress operational bootstrap nudges; at most one contextual block is injected per prompt (≤120 words, ≤5 bullets)
- **Completion reminder**: when `completionReminder` is enabled, risky code edits append a single prompt-visible impact-enabled `kb_check` reminder exactly once per cached context
- **Runtime maintenance overlay**: static `maintenanceDegraded` from posture is merged with a latched runtime overlay (sync disabled/unavailable/failing) so degraded state is consistently reflected in prompts, logs, and mode decisions
- **Decisions and firm rules**: the first edit of code that implements a firm requirement (a rule the person set) is stopped once via `tool.execute.before` so the agent reads the rule first; a change that breaks it is recorded as an assumption the person settles before the pull request (`KIBI_CONFIRM_FIRM_EDITS=0` turns that off); this guard runs through `tool.execute.before` on OpenCode v1 and through the `tool` domain's `execute.before` hook on OpenCode 2.x. A prompt that states a rule also gets a note with a `kb_record` capture template after the first source edit (v1 `chat.message`; the `prompt` session hook on 2.x), and an idle session asks to record unrecorded decisions (v1 `session.idle`; the `experimental.idle` session hook on 2.x, sent as a synthetic message). `@opencode/plugin` 2.x (the hooks were checked on 2.4.4 and 2.6.1; the plugin loads on 2.0.32 and later) has all of these. The 1.19 preview of the v2 API (`@opencode-ai/plugin` 1.19.6) has no tool or session domain, so there the plugin registers only the skills and, when the v1 entry is not loaded, the prompt guidance (in each agent's system text); the firm-requirement stop and the rule and signoff reminders need OpenCode v1 or 2.x. If an OpenCode 2.x refuses one of the hooks, the notice Kibi prints at load names it. Kibi's messages on 2.x also go to `<temp dir>/kibi-opencode-<uid>/kibi-opencode.log`, because 2.x shows a plugin's stderr only with `--print-logs`.
- **Three-mode enforcement**: `advisory` by default keeps guidance non-blocking; opt-in `strict` adds elevated validation cues; `hard` blocks the prompt for authoritative workspaces until the checkpoint cycle succeeds. Git hooks and KB validation checks remain the durable enforcement boundary for all modes.
- **Structured observability**: posture, risk, cache, degraded-mode, targeted-check, and guidance events flow through structured plugin logs

### KB Freshness Contract

Meaningful code, test, requirement, scenario, and symbol changes now require explicit
KB impact resolution before task completion. When source or documentation files are
modified, the plugin evaluates KB freshness evidence and surfaces a visible
`🧠 **Kibi freshness required**` block when KB impact is unresolved.

**Allowed resolutions:**
- **KB updated**: Run source-linked discovery via `kb_search`, create or update entities
  with `kb_upsert` (or remove with `kb_delete`), then run `kb_check`.
- **No KB impact**: Include a no-impact rationale in the final report after source-linked
  discovery via `kb_search` or `kb_query(sourceFile=...)` and `kb_check`.
- **Deferred/Failed**: Do not claim task completion.

For meaningful source edits, the first gate is MCP `kb_check` with impact options, for example `kb_check({sourceFiles:["src/feature.ts"], includeImpactDiagnostics:true, includeWorkingTreeDiff:true})`. These diagnostics guide symbol granularity, requirement ownership, and semantic review of linked requirements/tests; they do not prove source behavior matches prose.

### Dynamic Contextual Guidance

The plugin provides context-aware prompt guidance based on recent edits and workspace state:

- **Code edits**: Guidance for running impact-enabled `kb_check`, querying Kibi by sourceFile, preferring Kibi over comments, and adding or updating symbol traceability
- **Requirement edits**: Guidance for maintaining separate REQ/SCEN/TEST artifacts and avoiding embedded scenarios
- **KB doc edits**: Guidance for proper entity relationships and validation
- **Bootstrap needed**: Detection and nudges for uninitialized repos

### Targeted Validation Checks

After KB-document edits, the plugin queues targeted validation rules to run via background sync operations:

- **Must-priority requirement edits**: elevated validation including coverage checks (`must-priority-coverage`) and `strict-req-fact-pairing`
- **Traceability candidate code edits**: schedules `symbol-traceability` via reason `smart-enforcement.traceability`
- **Fact KB doc edits**: includes `strict-fact-shape` validation alongside standard structural checks
- **Requirement KB doc edits**: includes `strict-req-fact-pairing` validation alongside standard structural checks

The plugin inspects requirement frontmatter to detect `priority: must` and schedules elevated validation for critical requirements. Runs in background after sync completes, non-blocking. Can be disabled via `guidance.targetedChecks.enabled: false`.

### Loud `.kb/**` Edit Warnings

When `guidance.warnOnKbEdits` is enabled (default: `true`), manual edits to files under `.kb/**` trigger prominent warnings:

- Logs warning immediately
- Injects prompt guidance discouraging manual `.kb` edits
- Directs agents toward public MCP tools (`kb_upsert`, `kb_query`, etc.)

### Session Tracking and Pattern Detection

The plugin tracks warning patterns across the session and provides periodic summaries:

- **Warning categories**: kb-edit, embedded-scenario-in-req, embedded-test-in-req, long-comment-missed-fact, missing-traceability, bootstrap-needed
- **Repeated pattern alerts**: Warns when the same anti-pattern occurs 3+ times
- **Session summaries**: Periodic logs of total warnings and top patterns (default: every 30 minutes)
- **Top files with warnings**: Tracks which files generate the most guidance
- **Requirement linting**: Detects embedded scenarios/tests in requirement files

Example session summary:
```
session.summary: 12 total warnings
  kb-edit: 3
  missing-traceability: 5
  bootstrap-needed: 1
  embedded-scenario-in-req: 3
session.patterns: Repeated anti-patterns detected:
  missing-traceability: 5 occurrences
```

### Durable Knowledge Comment Detection

When editing code files, the plugin analyzes long comments and docstrings for durable knowledge that should be routed to Kibi instead of inline comments:

- **Supported languages**: JavaScript/TypeScript (`//`, `/* */`, `/** */`) and Python (`#` blocks, true docstrings)
- **Smart filtering**: Only analyzes comments above `guidance.commentDetection.minLines` threshold
- **Classification**: Automatically categorizes as FACT (strict domain facts: invariants/limits/cardinalities), ADR (decisions/tradeoffs), REQ (behavior), SCEN (flows), or TEST (verification)
- **Specific routing guidance**: Injects targeted prompts based on classification:
  - FACT: "This looks like a strict domain fact (invariant/property/limit); route to a FACT via Kibi. Bug/workaround notes use `fact_kind: observation` or `meta`."
  - ADR: "This looks like decision rationale; route to an ADR"
  - REQ: "This looks like behavior intent; route to a REQ"
- **Deduplication**: Tracks seen comments by fingerprint to avoid repeated guidance
- **Non-blocking**: Analysis runs without blocking sync or other operations

Example Python file triggering FACT guidance:
```python
"""
User accounts must have unique email addresses.
Each user can have at most 5 active sessions.
Sessions expire after 30 minutes of inactivity.
"""
```

### Prompt Guidance Injection

The plugin injects guidance into OpenCode sessions to improve agent grounding. Uses `<!-- kibi-opencode -->` sentinel to prevent duplicate injections and respects `prompt.enabled` and overall `enabled` config flags.

### Skills

The plugin registers Kibi's bundled skills (`kibi-usage`, `kibi-decisions`,
`kibi-bootstrap` and the rest) as native OpenCode skills: on OpenCode v1 its config hook adds
the `skills` folder the package ships to `skills.paths`, next to any paths or
URLs you list yourself; on OpenCode 2.x it adds each skill once through the
`skill` domain's editor (the 1.19 preview of the v2 API takes the folder as one
directory source). The agent sees them in OpenCode's skill list
and loads them by name. The folder is a generated mirror of the canonical
skills (`scripts/sync-agent-skills.ts --target opencode`).

### Bootstrap Command

OpenCode exposes the canonical bootstrap skill as `/kibi-bootstrap`. The
command routes an explicit request to the read-only planner and its typed
approval/apply workflow.

OpenCode may show Kibi MCP tools with the configured server prefix. For example, canonical MCP names such as `kb_plan_bootstrap`, `kb_upsert`, and `kb_check` can appear to agents as `kibi_kb_plan_bootstrap`, `kibi_kb_upsert`, and `kibi_kb_check`. Use the visible `kibi_kb_*` identifier when OpenCode requires an exact tool name; it maps to the same MCP operation.

### Discovery-first capability guidance

Agent-visible guidance selects the curated public MCP surface when visible or the equivalent dedicated CLI JSON routes in a trusted workspace:

- Discovery/reporting: `kb_search`, `kb_query`, `kb_status`, `kb_find_gaps`, `kb_coverage`, `kb_graph`
- Mutation/validation: `kb_upsert`, `kb_delete`, `kb_check`

In OpenCode tool pickers or logs, these may be displayed with the `kibi_` server prefix, for example `kibi_kb_search` or `kibi_kb_upsert`.

The plugin guidance prefers `kb_search` for broad discovery, then `kb_query` for exact/source-linked follow-up.

### Background Sync Operations

Internal maintenance automatically syncs the knowledge base after relevant file edits:

- Single-flight scheduler (no overlapping syncs)
- Debounce window (default: 2000ms)
- Dirty flag triggers one trailing rerun after active sync completes
- **Idle suppression**: Background sync attempts triggered by session idle are suppressed after an operational sync failure is latched (`scheduler_sync_failed`). Manual edits and tool executions continue to schedule syncs to allow for recovery.

### Non-Blocking UX

- Sync runs in background, never blocks OpenCode
- **Non-blocking toast delivery**: Toast transport is best-effort. The plugin detects available OpenCode TUI capabilities (`client.tui.toast` or `client.tui.showToast`) and uses the official SDK contract. Toast failures resolve to structured `SendToastResult` objects (`delivered`, `unavailable`, `failed`) rather than throwing or falling back to raw HTTP requests.

### Requirements signoff in the TUI

Agents paste `kibi signoff --format md` output as a fenced `kibi-signoff`
block (the requirements a change adds, rewrites or affects) or a
`kibi-questions` block (the decisions waiting for you); the plugin's guidance
and the `kibi-decisions` skill tell them to use `--format md` here, because
the default output is unfenced Markdown for other hosts. In OpenCode 2 the TUI plugin draws these
blocks as a framed card with rendered Markdown instead of a code block, a
toast announces each new view, and `/kibi-signoff` (also in the command
palette) shows the latest one again. OpenCode 1 gets the toast. The view is
read from `.kb/briefs/signoff/latest.json` and `latest.md`, which every
`kibi signoff` run writes.

## Configuration

Config files (project overrides global):

- Global: `~/.config/opencode/kibi.json`
- Project: `.opencode/kibi.json`

### Config Keys

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable all plugin features |
| `autoUpdate` | boolean | `true` | Automatically refresh the cached `@getkibi/opencode` plugin package on OpenCode startup unless the plugin array uses an exact semver pin |
| `prompt.enabled` | boolean | `true` | Enable prompt guidance injection |
| `prompt.hookMode` | string | `"auto"` | Hook mode: `auto`, `chat-params`, `system-transform`, `compat` |
| `sync.enabled` | boolean | `true` | Enable automatic sync |
| `sync.debounceMs` | number | `2000` | Debounce window in milliseconds |
| `sync.ignore` | string[] | `[]` | Additional paths to ignore |
| `sync.relevant` | string[] | `[]` | Additional relevant paths |
| `ux.toastStartup` | boolean | `true` | Show the startup confirmation toast independently from sync-status toasts |
| `ux.toastFailures` | boolean | `true` | Show failure toasts for sync/check issues |
| `ux.toastSuccesses` | boolean | `false` | Show success toasts for sync/check completion |
| `ux.toastCooldownMs` | number | `10000` | Cooldown between repeated UX toasts |
| `guidance.dynamic` | boolean | `true` | Enable dynamic contextual guidance |
| `guidance.warnOnKbEdits` | boolean | `true` | Enable loud warnings for .kb/** edits |
| `guidance.factFirstDomainRouting` | boolean | `true` | Enable FACT-first domain routing suggestions |
| `guidance.commentDetection.enabled` | boolean | `true` | Enable comment content analysis |
| `guidance.commentDetection.minLines` | number | `6` | Minimum lines to trigger comment analysis |
| `guidance.targetedChecks.enabled` | boolean | `true` | Enable post-sync targeted validation checks |
| `guidance.sessionSummary.enabled` | boolean | `true` | Enable periodic session summary logs |
| `guidance.sessionSummary.logIntervalMs` | number | `1800000` | Session summary interval (30 min) |
| `guidance.smartEnforcement.enabled` | boolean | `true` | Enable posture-aware, risk-aware guidance routing |
| `guidance.smartEnforcement.mode` | string | `"advisory"` | Smart-enforcement mode: `advisory`, `strict`, or `hard` |
| `guidance.smartEnforcement.preflightTtlMs` | number | `600000` | Guidance/cache TTL for repeated prompt suppression |
| `guidance.smartEnforcement.idleResetMs` | number | `1800000` | Idle window before smart-enforcement state resets |
| `guidance.smartEnforcement.degradedMode` | string | `"warn-once"` | Degraded-mode logging policy: `warn-once` or `structured-only` |
| `guidance.smartEnforcement.requireRootKbForStrict` | boolean | `true` | Only allow strict behavior for authoritative root KB postures |
| `guidance.smartEnforcement.completionReminder` | boolean | `true` | Emit a single completion-time KB check reminder for risky edits |
| `logLevel` | string | `"info"` | Log level: `debug`, `info`, `warn`, `error` |

### Hook Policy

Per ADR-016, prompt text injection uses only `experimental.chat.system.transform`. The `chat.params` hook is reserved for model option enrichment (temperature, topP, etc.) and never carries prompt text.

Smart enforcement is `advisory` by default: prompt injection can warn, explain, or remind without blocking the editor. Opt-in `strict` escalates validation reminders, and `hard` can block the prompt for authoritative roots and linked worktrees until the Kibi checkpoint passes. Hard failures outside the plugin surface still belong to CLI hooks (`pre-commit`) and explicit check commands.

### Logging Policy

The plugin follows a **silent-except-operational-errors** policy for terminal output, with a three-tier failure classification:

| Classification | Examples | Surface | Terminal | Structured |
|---------------|----------|---------|----------|------------|
| **Advisory (background)** | routine `info()`, `warn()`, scheduler check failures, degraded-mode latches, `errorStructuredOnly()` | `client.app.log()` | No | Yes, via `client.app.log()` |
| **Operational (plugin)** | bootstrap-needed, sync failure, hook/init failure | `error()` | Yes, exactly one prefixed `console.error` (`[kibi-opencode]`) | Yes, via `client.app.log()` |
| **Authoritative external** | git hooks, CLI checks | Outside plugin surface | N/A | N/A |

### Failure Routing Contract

The logger exposes two error-level surfaces with distinct routing semantics:

- **`error(msg, metadata?)`** — Operational plugin failures. Emits exactly one prefixed `console.error` (`[kibi-opencode]`) for terminal visibility, plus `client.app.log()` when a client is bound. Structured log rejection does not emit secondary console noise. Use for bootstrap-needed, hook/init failures, and sync failures that require developer attention. Operational sync failure payloads include diagnostic metadata: `syncCommand`, `syncStdout`, `syncStderr`, and `syncErrorMessage`.
- **`errorStructuredOnly(msg, metadata?)`** — Advisory background maintenance failures. Routes through `client.app.log()` only when a client is bound and remains terminal-silent even when the structured transport rejects. Use for scheduler check failures and degraded-mode latches.



**Contract rule:** Once `client` is bound (after `setClient()`), advisory paths (`info()`, `warn()`, `errorStructuredOnly()`) MUST stay on `client.app.log()` and remain terminal-silent. Operational failures use `error()` for a single prefixed terminal emission without duplicating console output when structured logging rejects.

Routine diagnostics route through [`client.app.log()`](https://opencode.ai/docs/plugins/) and never appear in the terminal. Only operational error-class events break terminal silence. This keeps the developer's workspace clean while preserving full visibility in structured logs for debugging.

### Toast Transport Contract

The plugin uses the official OpenCode toast APIs with automatic capability detection:

1. **Legacy transport**: `client.tui.toast(payload)` — used when available in plugin context
2. **SDK transport**: `client.tui.showToast({ body: payload })` — used as fallback
3. **No capability**: Returns `{ status: "unavailable", reason: "missing-capability" }`
The `sendToast` helper returns a discriminated `SendToastResult` union and never throws. There is no raw HTTP fallback.
The `experimental.chat.system.transform` hook handles prompt injection (see [Hook Policy](#hook-policy)). The `chat.params` hook is compatibility-only and never carries prompt text.

### Hook Modes

- `auto`: Use `experimental.chat.system.transform` (primary); `chat.params` is a no-op registration for host compatibility
- `chat-params`: Disable prompt injection; `chat.params` hook is registered but does not modify prompt text
- `system-transform`: Force `experimental.chat.system.transform` for prompt injection
- `compat`: Disable prompt injection entirely, conservative sync only

## Disablement

### Project-Level Disablement

Create `.opencode/kibi.json`:

```json
{
  "enabled": false
}
```

This disables all plugin features even if loaded globally.

### Feature-Level Disablement

Disable specific features while keeping others:

```json
{
  "prompt": {
    "enabled": false
  },
  "sync": {
    "enabled": false
  }
}
```

## Troubleshooting

If you see a false "workspace needs Kibi bootstrap" warning even though `.kb/manifest.json` and the canonical knowledge lanes exist, this usually means a stale plugin cache. Leftover `.kb/config.json` custom paths are ignored. See [the troubleshooting guide](https://getkibi.dev/guide/troubleshooting.html#opencode-shows-workspace-needs-kibi-bootstrap-before-the-tui) for recovery steps.

## Architecture

This is a thin bridge layer per ADR-016:

- **Agent-visible guidance**: visible public MCP tools or trusted project-local CLI JSON routes (`--input`), with a blocked/operator state when neither is available
- **Discovery-first workflow**: Agents are guided to use `kb_search` first, then `kb_query`, then reporting tools like `kb_status`, `kb_find_gaps`, `kb_coverage`, and `kb_graph` when needed
- **Internal maintenance**: Background sync operations handle KB synchronization; agents do NOT run sync commands directly
- Does NOT own KB storage, parsing, or validation

### Future: File-Context Virtual Injection

A proposed enhancement would inject Kibi context hints into file-read results (e.g., "This symbol has linked requirements"). This is **deferred** because:

1. OpenCode's current plugin surface does not expose file-content interception hooks
2. The `experimental.chat.system.transform` hook only supports system prompt injection
3. Symbol metadata from `.kb/symbols.yaml` can inform this feature once host support exists

Current workaround: static system prompt guidance directs agents to query Kibi explicitly.

### File-Context Guidance

The plugin provides proactive guidance when agents perform file operations:

- **File-create/edit guidance**: When an agent creates or edits a source file, the plugin may inject reminders to check Kibi for that path if e2e evidence exists.

- **File-delete safety guidance**: When an agent attempts to delete a file, the plugin injects a safety check reminding the agent to verify if the file implements any Kibi requirements before removal.

### Repository Ignore Support

The OpenCode plugin respects the repository ignore policy used by Kibi's discovery pipeline. In practice this means:

- The plugin's background sync and file-event handling skip paths matched by repository `.gitignore` files, nested `.gitignore` files, and `.git/info/exclude`.
- The plugin also treats a curated set of tool/runtime directories as never-relevant for KB sync (for example: `.sisyphus`, `.opencode`, `.git`, `node_modules`, `vendor`, `third_party`). Derived `.kb/branches`, `.kb/recovery`, `.kb/verification`, and `.kb/briefs` trees are ignored; authored knowledge lanes under `.kb/` are not.

When a file event occurs for an ignored path, the plugin skips processing and will not surface candidate guidance for that file. This avoids noisy sync triggers and prevents build/editor artifacts from triggering KB sync work.

- **E2e reminder evidence**: File-operation reminders use exact Kibi graph evidence first (`covered_by` links to `[e2e]`-tagged entities or `/e2e/`-sourced entities) and narrow path heuristics second. Package-level e2e tests do not trigger "authoritative evidence" flags at the file level.

- **Session suppression**: To minimize prompt noise, this guidance is suppressed after the first occurrence per path per session.

- **Current-host scope**: This feature uses host-side event monitoring to detect intent; it does not intercept or modify actual file content returned by the Read tool.

## License

AGPL-3.0-or-later
