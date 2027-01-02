# kibi-claude development and dogfooding

## Dogfood in this repository

Opening Claude Code in this repository (or any of its worktrees) runs the
working-tree hooks from `.claude/settings.json`. The checkout MCP server is
enabled once from `.mcp.dev.json` (below). Nothing in this setup changes for
anyone outside this repository.

| Piece | Where it comes from |
| --- | --- |
| Hooks | `.claude/settings.json` runs `$CLAUDE_PROJECT_DIR/packages/claude/lib/hook-runner.mjs`, the committed bundle of the checkout you opened |
| MCP server | Root `.mcp.json` is the public consumer config (`npx --no-install kibi-mcp`) so directory scanners do not copy the checkout launcher. Claude Code dogfood of this checkout uses `.mcp.dev.json`, which starts the workspace `kibi-mcp` through `packages/cursor/scripts/worktree-resolver.sh`, the same resolver the Cursor dogfood uses. A worktree without a local build falls back to the primary checkout's build, or builds one. Enable that checkout server once per clone or worktree (see below); Claude Code local scope then overrides the project `.mcp.json` |
| Skills | Served through the MCP `kb_skills` tool (`action: "list"` / `"load"` / `"read"`) |
| Released plugin | `.claude/settings.json` sets `"kibi-claude@kibi": false`, so a user-level install from the marketplace never runs alongside the dogfood hooks |

First session in a fresh clone:

1. Accept the workspace trust dialog. Project hooks and `.mcp.json` load only
   in trusted folders.
2. Enable the checkout MCP server (once per clone or worktree). Local scope
   is stored in `~/.claude.json` for this project path and overrides the
   committed public `.mcp.json`:

   ```bash
   claude mcp add-json --scope local kibi "$(node -e 'process.stdout.write(JSON.stringify(require("./.mcp.dev.json").mcpServers.kibi))')"
   ```

   Without that step, Claude Code starts the public `npx --no-install kibi-mcp`
   server from root `.mcp.json`. That uses a project-local install when one
   exists, and it does not mark telemetry as internal or follow the worktree
   resolver.
3. Approve the `kibi` server when Claude Code asks, or later with `/mcp`.
4. Optional: `bun run sync:claude-dogfood` builds the CLI, runtime, MCP, and
   plugin. Hooks work without it because the bundle is committed.

After changing `packages/claude/src/`, rebuild the bundle so the next hook
invocation picks it up. No session restart is needed:

```bash
bun run --filter ./packages/claude build:hook-bundle
```

`tests/distribution.test.ts` fails when the committed bundle is stale. The
repo-level `scripts/tests/dogfood-config.test.ts` fails when the dogfood hook
events and matchers drift from `hooks/hooks.json`, or when any local path
the dogfood configs reference goes missing.

To see exactly what a hook injects, feed it a payload by hand:

```bash
printf '%s\n' '{"hook_event_name":"PreToolUse","session_id":"manual","cwd":"'"$PWD"'","tool_name":"Read","tool_input":{"file_path":"packages/cli/src/engine.ts"}}' | node packages/claude/lib/hook-runner.mjs
```

The dogfood hooks run outside the plugin, so `CLAUDE_PLUGIN_DATA` is unset.
Session memory and the index cache then live in
`$TMPDIR/kibi-claude-<uid>/`. Delete that directory to reset what the hooks
consider already shown.

To opt out on your machine, override the hooks in
`.claude/settings.local.json` (gitignored). For example, set
`"disableAllHooks": true`, or set `"kibi-claude@kibi": true` in
`enabledPlugins` to run the released plugin instead.

## Test the packaged plugin

Dogfood exercises the hook code, but not the plugin packaging. To load the
plugin exactly as consumers get it (manifest, `.mcp.json` launcher, skills
namespaced as `/kibi-claude:*`), start a session with the plugin directory.
Do this from a Kibi workspace other than this repository, or in this one after
setting `"disableAllHooks": true` in `.claude/settings.local.json` so the
dogfood hooks don't also run:

```bash
claude --plugin-dir packages/claude
```

```bash
claude plugin validate packages/claude
```

## External consumers

Consumers get nothing by default. They opt in by adding the marketplace and
installing the plugin (`claude plugin install kibi-claude@kibi`). The dogfood
hooks live in this repository's `.claude/settings.json`. The checkout MCP
launcher lives in `.mcp.dev.json` and is enabled at Claude Code local scope;
root `.mcp.json` stays the public consumer config.
