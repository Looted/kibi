# @getkibi/dsh

Kibi for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh).

dsh is a developer preview and its plugin interface still changes between releases. This package supports dsh `>=0.3.0-rc.4 <0.5.0`.

## Install

In your repository (the Kibi packages are project-local):

```bash
npm install --save-dev @getkibi/core @getkibi/cli @getkibi/mcp
npx kibi init
```

Then add the plugin to each dsh profile you use:

```bash
dsh plugin --profile headless add @getkibi/dsh
dsh plugin --profile web add @getkibi/dsh
```

The plugin does nothing in a directory that has no Kibi knowledge base, so one profile can serve every project.

## What it adds

For each agent whose session directory is in a Kibi repository:

- the Kibi session brief, as a system prompt section, which once per Kibi release names the optional plugins that fit the project;
- the project-local Kibi MCP server (`npx --no-install kibi-mcp`), as `mcp__kibi__kb_*` tools;
- the bundled Kibi skills;
- a note when a prompt states a rule or decision;
- the requirements linked to code the agent reads, searches or edits, including through shell commands;
- one reminder before a turn ends when source changed and nothing was recorded or checked.

It warns and never rejects a step. The one tool call it denies is one that opens a pull request or marks one ready for review while an assumption you have not answered is open. Otherwise the Git commit gate is what blocks.

## Differences from other hosts

- dsh takes no added context before a tool call runs, so what an edit earns beforehand (the firm requirement notice, what must stay true, a Kibi level change) arrives with the call's result.
- Subagents get the same context and tools. Their edits count toward the parent session's one reminder.
- dsh removes variables whose names contain `KEY` from an MCP server's environment. The plugin passes `GIT_CONFIG_KEY_<n>` through again, because Git refuses to run when `GIT_CONFIG_COUNT` is set without them.

Without the plugin, register the server with dsh's MCP client plugin: command `npx`, arguments `--no-install kibi-mcp`, working directory your repository.
