# kibi-claude

Claude Code plugin for Kibi. It shows the agent the project's recorded intent
(requirements, their tests, and the symbols that implement them) at the moment
it reads or edits code. It also reminds the agent, once, to keep the knowledge
base current before it finishes.

The plugin is optional. It builds on the project-local `@getkibi/core`,
`@getkibi/cli`, and `@getkibi/mcp` packages and does not install, replace, or modify
them. In workspaces that have no Kibi (no `.kb/manifest.json` at the project
root), every hook stays silent and the MCP server exposes no tools.

## Install

The repository root is a Claude Code and Claude desktop app marketplace (`.claude-plugin/marketplace.json`).

```bash
claude plugin marketplace add Looted/kibi
```

```bash
claude plugin install kibi-claude@kibi
```

Or use `/plugin` inside Claude Code. The hooks need Node.js 18+ on `PATH`.
The KB tools need Node.js 22+ and project-local `@getkibi/cli`, `@getkibi/mcp`, and
`@getkibi/core`. SWI-Prolog comes bundled with them on Linux (x64, arm64) and
macOS; only other platforms need SWI-Prolog 9+ on `PATH` (see the
[installation guide](https://getkibi.dev/guide/install.html)).

The hook runner is committed as a single self-contained file
(`lib/hook-runner.mjs`), so installs from GitHub work without a build step.

## Requirements signoff

`kibi signoff` prints plain Markdown that Claude Code renders in the reply, and
`/kibi-signoff` runs it for you. A fenced `kibi-signoff` or `kibi-questions`
block pasted by an agent on an older skill still renders, through the
`MessageDisplay` hook below.

In Claude Code on the web, the desktop app and other cloud sessions, the
plugin loads only when the repository asks for it. Commit this to the
repository's `.claude/settings.json` so every session there gets the hooks,
skills and `/kibi-signoff`:

```json
{
  "extraKnownMarketplaces": {
    "kibi": { "source": { "source": "github", "repo": "Looted/kibi" } }
  },
  "enabledPlugins": { "kibi-claude@kibi": true }
}
```

Where the agent's replies go through a messaging tool instead of plain text,
the skills tell it to pass the Markdown as the message and to attach or
publish `.kb/briefs/signoff/latest.html`, the self-contained page with the
full view, when the tool can carry a file or a page.

## What the agent sees

Output is `additionalContext`, with two exceptions: an edit of code that
implements a firm requirement is put to you first (below), and a signoff view
in a reply is shown as rendered Markdown (also below). Nothing is ever
denied, no tool input is rewritten, and no workspace file is written. Every snippet is the
first layer of progressive disclosure: requirement IDs and titles, the linked
symbols, and the exact call that opens the next layer. Snippets are capped at
1,200 characters and phrased as project facts.

| When | What | How often |
| --- | --- | --- |
| Session start | The shared Kibi session brief (search for recorded intent before changing behaviour, record decisions with their reason, run `kibi check --staged` before finishing, ask before making a recorded rule false), then one line: how many files have requirement-linked symbols, the MCP tool prefix and CLI peer, and the `kibi-usage` skill. After a compact or clear, the snippets and notices already shown this session may appear again, because they are no longer in the model's context; a resume keeps them suppressed | Each start, resume, clear, and compact |
| Before `Read` of a linked source or test file | Requirements with titles, the symbols that implement them, covering tests, and the next-layer calls (`kb_query` by id, intent-mode `kb_search` with `sourceLocations`). A read window (`offset`/`limit`) names the symbol it lands in | Once per file per session. Skipped if the agent already queried that file or all of its requirements through Kibi |
| Before `Edit`/`MultiEdit`/`Write`/`NotebookEdit` | First edit of an unseen file: the same snippet, plus what the lead requirement must keep true (up to two facts linked by `constrains`, `requires_property`, `requires_predicate`, or `requires_rule`) and its decision (ADR), the symbol the edit lands in (found from `old_string` and the symbol coordinates), and the `kb_check` impact call. A superseded or retired lead requirement gets no "must keep true" or "Decision" line. File already shown by a read (or queried through Kibi): the symbol the edit lands in, the "must keep true" and "Decision" lines, and the `kb_check` call, without repeating the requirements, tests, and next-layer calls. Later edits of the file: one line, and only when the edit lands in a symbol not yet named | Once per file, then once per new symbol |
| Before an edit lands in a symbol that implements a firm requirement | A warning to the agent (`additionalContext`) naming the symbol and the requirement; no permission prompt, so a session nobody watches keeps running. A `Write` over the file, or a shell command that writes it in place, counts as touching all of its symbols; a shell command that puts the file back later in the same command does not. Requirements are firm when marked `firmness: firm` or written by a person (not an agent); superseded and retired ones never warn. `kibi check --staged` blocks the commit until each edited symbol has a current keeps receipt. Set `KIBI_CONFIRM_FIRM_EDITS=0` to turn the warning off | Until the edit lands, then not again for that requirement in the session |
| Before a tool call that moves the Kibi level or lowers a requirement's `required_evidence` (an edit of `package.json`, `.kb/setup.json` or a requirement, a shell command, a `kb_upsert` or `kb_record`) | A warning to the agent (`additionalContext`); no permission prompt. The change is the person's decision: `kibi signoff` lists it, and `kibi check --staged` blocks the commit (`decision_unapproved`) until their approval is recorded with `kibi signoff --approve -` | Every time |
| Before editing an unowned source file | One note: the requirements whose titles share words with the path or with your latest prompt, and the intent-mode `kb_search` call. With no such requirement, the note says nothing recorded is known to cover the file and that a decision made for it is recorded with `kb_upsert` before the work is reported done | Once per file |
| Prompt that reads as a rule ("must", "never", "from now on", ...) | That a rule you state is recorded with `kb_upsert` as part of the change, after checking `kb_search` for a recorded rule it changes | Each such prompt |
| First source edit after a prompt that reads as a rule | A `kb_upsert` template for the requirement (title, firm, your words as origin, the rule as one sentence, the changed file and function as `implementedBy`), unless the session already wrote with `kb_upsert` | Once per session |
| Before the first `Grep`/`Glob` | One tip that intent questions are answered by `kb_search` | Once per session, and never after the agent has used Kibi |
| Direct `.kb/` reads or edits | One note that `kb_query`/`kb_upsert` keep the store consistent | Once per session |
| A reply that contains a `kibi signoff` view (a fenced `kibi-signoff` or `kibi-questions` block) | The `MessageDisplay` hook hides the fence lines on screen, so the requirements summary or the numbered decisions render as headings, quotes and lists instead of a code block. The transcript and the model keep the original text. Set `KIBI_SIGNOFF_DISPLAY=0` to turn this off | Every streamed batch; batches without such a block pass through unchanged |
| `Stop` | Source files edited without a later impact check, with the exact `kb_check` call, or a no-impact rationale. When the session changed source files and wrote nothing with `kb_upsert`, also asks the agent to record the decision you stated with `kb_upsert`, quoting the rule phrase of your prompt when one was detected, or to say why that phrase is not a rule. When the session wrote a requirement and `kibi signoff` has not run since, asks the agent to show you the signoff view before reporting the work done. Sent as `hookSpecificOutput.additionalContext`, which Claude Code 2.1.163 and later hand to the agent as non-error feedback and continue the turn for; earlier versions drop it | Impact: once per file; a later edit makes the file pending again. Recording and signoff: once per session each. Respects `stop_hook_active` |

Unlinked source files, docs, config, and generated or vendored paths get no
snippet on read.

A check acknowledges pending edits when it names the files in `sourceFiles` or
covers the working tree (`includeWorkingTreeDiff: true`). A project-local CLI
`kibi check` run through Bash also counts, and so does a successful `git
commit` in a repository whose pre-commit hook runs Kibi's staged check,
because that commit passed the gate. `--no-verify` commits don't count. KB
usage is recognized under any MCP host prefix (for example
`mcp__plugin_kibi-claude_kibi__kb_check`) and through the CLI (`npx
--no-install kibi search --input -`).

## Hosts that install Claude Code plugins

Factory Droid runs these hooks too. It names its tools differently (`Execute`,
`Create`, `ApplyPatch`, `kibi__kb_*`) and sends `old_str`/`new_str` for an
edit; the hooks read both spellings. A host whose tool calls carry no
`tool_use_id` (Droid's do not) is not relied on to show what a hook says before
a tool call or at stop: the hooks say the pre-tool context again after the call,
and give the stop reminder as a `block` decision, once. Claude Code names every
call, so it gets exactly what is described above.

## Performance

Hooks never call the Kibi CLI or engine. A KB round trip costs seconds, which
is too slow to run before every read. Instead, the runner line-scans
`.kb/symbols.yaml` and `.kb/symbol-coordinates.yaml` into a file-keyed index.
It caches that index in `${CLAUDE_PLUGIN_DATA}` and rebuilds it only when
either manifest's size or mtime changes. Requirement titles come from the
frontmatter of `.kb/requirements/<ID>.md`, with at most four small reads per
snippet.

On the Kibi repository itself (3,680 symbols, 1.4 MB manifest), the one-time
index build takes about 85 ms. Later hook processes take 40–60 ms each,
including Node startup.

Session memory is an append-only journal per workspace and session, so hooks
for parallel tool calls never lose each other's events.

## Diagnostic usage log (opt-in)

This local log is separate from Kibi's anonymous usage statistics, which are on
by default; `KIBI_TELEMETRY=0`, `DO_NOT_TRACK=1` or `kibi telemetry disable`
turns those off (see the
[usage telemetry guide](https://getkibi.dev/guide/telemetry.html)).

The plugin writes no diagnostic log by default. To capture usage for diagnosis, set
`KIBI_DIAGNOSTIC_MODE=1` in the environment Claude Code inherits — for example
in the `env` block of `~/.claude/settings.json`. The MCP server, the CLI JSON
routes, and these hooks all honor that one variable.

When opted in, the hooks append rows tagged `interface: "hook"` and
`host: "claude-code"` to the workspace's `.kb/usage.log`. A row notes which
source, test, or `.kb/` file the agent read or edited (with the requirements
the file's symbols implement), which Kibi operation a call ran through MCP or
the CLI, whether a requirement snippet was shown or suppressed, and whether the
session had used Kibi yet, keyed by the Claude Code session id. The row format
is shared with the Cursor, Codex, ZCode, and OpenCode plugins
(`@getkibi/agent-core/hook-usage-log`). `kibi usage-metrics` turns these rows into
the `lookup_before_first_edit` metric: the share of sessions that ran
`kb_search` or `kb_query` before their first edit of a requirement-linked
file. Remove the variable to stop recording.

## Layout

- `.claude-plugin/plugin.json`: plugin manifest.
- `.mcp.json`: the `kibi` MCP server, started through `lib/mcp-launcher.cjs`.
  The launcher resolves the workspace from `CLAUDE_PROJECT_DIR`, is silent
  outside Kibi workspaces, and proxies the project-local `@getkibi/mcp`. The
  `PreToolUse` hook adds `workspaceRoot` (the session's current workspace) to
  a Kibi MCP call that carries none, so a session that moves into a git
  worktree, as Claude Code desktop sessions do, is answered from that
  worktree's branch rather than the checkout the server started in. A
  `workspaceRoot` the agent passes is kept. Set `KIBI_WORKSPACE` to pin one
  workspace instead.
- `hooks/hooks.json`: `SessionStart`, `UserPromptSubmit`, `PreToolUse` (read,
  edit, and search tools), `PostToolUse` (edit tools, Bash, and `kb_*` MCP
  tools), `Stop`, and `MessageDisplay` (signoff views).
- `lib/hook-runner.mjs`: generated bundle of `src/hook-runner.ts`
  (`bun run build:hook-bundle`). It is committed, and a test checks it for
  drift.
- `lib/signoff-display.mjs`: generated bundle of `src/signoff-display.ts`,
  the `MessageDisplay` hook. It imports nothing from Kibi and exits at once
  for text without a signoff block.
- `skills/`: generated mirror of the canonical Kibi skills
  (`scripts/sync-agent-skills.ts --target claude`). `name` is the skill id,
  so the skills are invoked as `/kibi-claude:kibi-usage`,
  `/kibi-claude:kibi-bootstrap`, and so on.

## Development

```bash
bun run build:claude
```

```bash
bun test ./packages/claude
```

```bash
claude plugin validate packages/claude
```

This repository dogfoods the working-tree plugin automatically: see
[DEV.md](DEV.md) for the setup, and for testing the packaged plugin with
`claude --plugin-dir packages/claude`.

## Manual MCP fallback

Use this only when the plugin is not installed. It invokes the
project-local `@getkibi/mcp` directly and adds no hooks:

```json
{
  "mcpServers": {
    "kibi": {
      "command": "npx",
      "args": ["--no-install", "kibi-mcp"]
    }
  }
}
```
