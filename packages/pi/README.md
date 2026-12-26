# @getkibi/pi

Kibi package for the [Pi coding agent](https://github.com/earendil-works/pi). Part of [Kibi](https://getkibi.dev/), the requirements framework for AI coding agents.

It brings Kibi into Pi sessions without replacing the base packages: install `@getkibi/core`, `@getkibi/cli` and `@getkibi/mcp` in the project and run `kibi init` first.

## Install

```bash
pi install npm:@getkibi/pi
```

That adds the package to your personal Pi settings; it stays silent in directories that have not adopted Kibi. To declare it for one project instead, add `-l`, which writes `.pi/settings.json` for the team (Pi loads it once the project is trusted).

## What it does

In a workspace with `.kb/`:

- **Session brief.** Added to the conversation before the first run, and again if compaction drops it. Once per Kibi release it names the optional plugins that fit the project.
- **Stated rules.** A prompt that states a rule or decision is noted, and the first source edit that follows gets a `kb_record` capture template.
- **Linked requirements.** After `read`, `grep`, `edit`, `write` and shell commands, the call's result also shows the requirements linked to the code, what they must keep true and why.
- **Warnings, not blocks.** An edit of code that implements a firm requirement, a change of the Kibi level or a lowered `required_evidence`, and a direct write under `.kb/` are pointed out to the agent. Nobody is prompted and these warnings block nothing; the commit gate (`kibi check --staged`) is what refuses a change. The one call the extension blocks is one that opens a pull request or marks one ready for review while an assumption you have not answered is open. Pi delivers these notes with the call's result, so the agent reads them after the call has run. `KIBI_CONFIRM_FIRM_EDITS=0` turns the firm-requirement notice off.
- **One reminder at the end.** If source changed and nothing was recorded or checked, or requirements were recorded without a signoff view, the run continues once with a reminder.
- **Kibi MCP server.** The project's own `kibi-mcp` is registered with Pi's MCP client, its tools named `mcp__kibi__kb_*`. This needs a trusted project with `@getkibi/mcp` installed locally; otherwise the agent is told to use the CLI. A server named `kibi` in `mcp.json` takes precedence.
- **Skills.** The bundled Kibi skills (`kibi-usage` and the rest).

A failure inside the extension is swallowed: Pi carries on as if the hook had not run.

## License

AGPL-3.0-or-later
