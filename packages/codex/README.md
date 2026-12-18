# @getkibi/codex

Optional Codex plugin for [Kibi](https://getkibi.dev/). It bundles Kibi's skills, MCP configuration and lifecycle hooks that warn, apart from one deny: the first edit of firm code. At session start the hook adds the shared Kibi session brief (search for recorded intent before changing behaviour, record decisions with their reason, run `kibi check --staged` before finishing, ask before making a recorded rule false), the `kibi-usage` skill, and a note when the git hooks are missing. When `apply_patch` changes code linked to a requirement, the hook adds that requirement, what it must keep true, its decision and its tests to the agent's context. When it changes a source file no symbol links to a requirement, the hook adds a one-time note with the `kb_search` call that finds requirements which may already describe that behavior (docs, tests and `.kb/` get no note). After an edit of a source file, the `PostToolUse` hook names the `kb_check` impact call next to the tool result (once per file per session). When the turn ends after source edits that no impact check covered, the Stop hook continues the turn once with the edited files and the exact `kb_check` call (`decision: "block"`; Codex shows `systemMessage` only to you, so that would not reach the agent). While a Stop hook already continued the turn (`stop_hook_active`), the reminder goes to you as a `systemMessage` instead. Session state lives in `PLUGIN_DATA`; without it (hooks configured outside a plugin), a per-user temp directory. The hooks also keep decisions in view while the agent works: when an edit changes code that implements a firm requirement, the `PreToolUse` hook denies that edit once per requirement per session (Codex sends a hook's context only after the tool call ran, so context alone could not stop it). The reason names the rule, tells the agent to ask the person before an edit that breaks it, or to make the same edit again when it keeps it (the retry, and any later edit of code implementing the same requirement in that session, goes through), and to record its verdict with `kb_review_firm_edit`. This is the only call the hooks deny, and they never write to `.kb`. `KIBI_CONFIRM_FIRM_EDITS=0` turns it off. A change to the Kibi level or to a requirement's `required_evidence` is not denied and nobody is asked: the agent is told it is the person's decision, to put it to them at signoff, and that `kibi check --staged` blocks the commit (`decision_unapproved`) until their approval is recorded with `kibi signoff --approve -`. The read rows of the requirement also arrive before an edit, when the agent reads the file first; a prompt that states a rule gets a note to record it with `kb_upsert`; its words help pick candidate requirements for unlinked files; and when the turn ends after source edits with nothing recorded in the knowledge base, the Stop hook continues the turn once to ask for that record. When the session wrote a requirement and `kibi signoff` has not run since, the Stop hook continues the turn once to show you the signoff view: plain Markdown with each requirement's statement, firmness, origin and proof state, plus a full page in `.kb/briefs/signoff/latest.html`.

The plugin is optional and builds on `@getkibi/core`, `@getkibi/cli` and `@getkibi/mcp`, which you install in the project first. It does not replace them.

## Install

Add the Kibi repository marketplace, open Codex, run `/plugins`, choose **Kibi Plugins** and install `kibi-codex` (the plugin id; its npm package is `@getkibi/codex`):

```bash
codex plugin marketplace add Looted/kibi
codex
```

### Trust the hooks

Installing the plugin does not turn its hooks on. Codex runs a plugin's hooks only after you trust them:

- When Codex starts it asks "Hooks need review" for the new hooks. Choose **Trust all and continue** (or **Review hooks**). **Continue without trusting** leaves Kibi without hooks: no session brief, read rows, edit notices or Stop reminders. The skills and MCP tools still load, so the plugin looks active.
- `codex exec` and other non-interactive runs skip untrusted hooks without any message. Trust the hooks in the interactive client first, or, for automation that uses a plugin you have vetted, pass `codex exec --dangerously-bypass-hook-trust`.
- Trust is tied to the installed plugin directory. Any plugin update, including a marketplace upgrade, changes it, turns the hooks back to untrusted and asks again. After every update, start Codex interactively and trust them again.
- A session that starts without the Kibi session brief means the hooks are not trusted yet.

The plugin only activates in workspaces that ran `kibi init` (a project root with `.kb/manifest.json`); elsewhere its hooks exit silently. Without the plugin, register the server directly:

```bash
codex mcp add kibi -- npx --no-install kibi-mcp
```

See the [Codex plugin guide](https://getkibi.dev/guide/install.html#optional-codex-plugin) for details and host limitations.

## Links

- [Documentation](https://getkibi.dev/)
- [Source](https://github.com/Looted/kibi)
- [Issues](https://github.com/Looted/kibi/issues)

## License

AGPL-3.0-or-later
