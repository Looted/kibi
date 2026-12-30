# @getkibi/openclaw

Kibi for [OpenClaw](https://docs.openclaw.ai): a native plugin that warns
OpenClaw's own coding tools about the requirements behind the code they change,
and bundles Kibi's skills.

One OpenClaw Gateway serves one agent that works across many repositories, so
the plugin never assumes a project. Each tool call belongs to the nearest
directory above its files that has a `.kb/` folder; calls outside every Kibi
project are left alone.

## What it does

- Sends a `kibi__kb_*` call that has no `workspaceRoot` to the project the
  session last worked in.
- Adds to tool results: the session brief (once per project per session, and,
  once per Kibi release, with the optional plugins that fit the project), the
  requirements linked to an edited file, and warnings about a direct `.kb/`
  write, a change to code that implements a firm requirement, and a change of
  the Kibi level or a lowered evidence floor.
- Reminds the agent once, for all projects together, about source edits no
  impact check covered. OpenClaw does not apply a "revise" request after a turn
  that had side effects, so the reminder is also added to the session's next
  prompt while the files stay unchecked. A `kibi check` that `exec` leaves
  running counts once it exits with 0, read from the `process` result or from
  the turn OpenClaw starts when the command ends (the first command that turn
  reports).

It warns and never asks for approval. The one call it blocks is one that opens
a pull request or marks one ready for review while an assumption you have not
answered is open. A call that names no directory, such as a pull request tool,
is judged by the project the session last worked in. Otherwise the commit gate
(`kibi check --staged`) is what blocks.

## Install

Verified with OpenClaw 2026.12.20.

```bash
npm install -g @getkibi/cli @getkibi/mcp
openclaw plugins install --accept-capabilities npm:@getkibi/openclaw
```

`--accept-capabilities` accepts the hooks and tool-result middleware the
plugin declares; OpenClaw 2026.12.24 refuses the install without it. OpenClaw
also warns that the plugin id `kibi-openclaw` differs from the npm name
`@getkibi/openclaw`. That is expected: the id is the key under
`plugins.entries` below.

Then add this to the OpenClaw config, with `KIBI_MCP_ROUTABLE_ROOTS` set to the
folder that holds your projects:

```json5
{
  mcp: {
    servers: {
      kibi: {
        command: "kibi-mcp",
        env: {
          KIBI_MCP_NO_WORKSPACE: "1",
          KIBI_MCP_ROUTABLE_ROOTS: "/home/me/projects",
        },
      },
    },
  },
  plugins: {
    entries: {
      "kibi-openclaw": {
        enabled: true,
        // Required for the stop reminder and the next-prompt reminder.
        hooks: { allowConversationAccess: true },
      },
    },
  },
}
```

- Name the MCP server `kibi` (or any name containing "kibi"): the plugin
  recognizes its tools by that name.
- `KIBI_MCP_NO_WORKSPACE=1` starts one server for the whole Gateway that
  answers each call from the project named by its `workspaceRoot`. The plugin
  does not start the server.
- Run `kibi init` in each project you want covered.

The plugin id is `kibi-openclaw`; `kibi` is the Kibi agent-plugin bundle.

## Limits

- The hooks run for OpenClaw's own agent harness. An OpenClaw agent that runs
  on another harness (such as Codex) does not send its tool results through
  this plugin; install that host's Kibi plugin for it.
- Requirement rows on file reads, the note on a prompt that states a rule, and
  the ask to record an unrecorded decision are not shown yet.
- A file named relative to the working directory, before the session's first
  tool result, cannot be placed in a project until that result arrives.
