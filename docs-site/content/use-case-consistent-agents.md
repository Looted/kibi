---
title: Keep every coding agent on the same requirements
description: Use Kibi to keep Claude Code, Cursor, Codex and other coding agents consistent with the same project requirements, across sessions, tools and branches.
---

Teams rarely use one coding agent. One person works in Claude Code, another in Cursor, a cloud agent picks up an issue overnight, and each session starts with an empty context window. Rules written into one tool's configuration do not reach the others, and a decision agreed in yesterday's chat is gone by tomorrow.

Kibi keeps one set of requirements in the repository and gives every agent the same way to read and check it.

## The problem

- **Each host has its own rules file.** `CLAUDE.md`, `.cursor/rules`, `AGENTS.md` and `GEMINI.md` drift apart, and none of them is checked against the code.
- **Sessions forget.** The reason behind a change ("we cap retries at three because the payment provider bills per attempt") lives in a chat that the next agent never sees.
- **Nothing stops a contradiction.** Two agents can implement opposite rules in two files, and both changes look fine in review.

## How Kibi keeps them consistent

**One source, in the repository.** Requirements, the reasons behind them, scenarios, tests and links to the code live in `.kb/` beside the code. Every agent, on every machine, reads the same files, and each Git branch has its own snapshot, so a feature branch's decisions stay with that branch. See [how Kibi works](how-it-works.md).

**One interface for every host.** The project-local `@getkibi/mcp` server gives Antigravity, Claude Code, Cursor, Codex, DeepSeek Harness, OpenCode, Mistral Vibe, Pi, ZCode, VS Code and any other MCP client the same tools, and agents without MCP call the same operations through the `kibi` CLI. [Connect your coding agent](connect-an-agent.md) lists the setup for each host.

**The rule appears where the work happens.** With a Kibi plugin, reading or searching code shows the requirements that own it, and before an edit the hook names the requirement the file implements, what it must keep true and why it exists. The agent does not have to remember to look.

**Fresh clones find it too.** `kibi init` writes a Kibi section into `AGENTS.md` (imported from `CLAUDE.md` and `GEMINI.md`), so a teammate's agent or a cloud agent working on a fresh clone learns that the knowledge base exists and how to use it.

**Contradictions are refused, not merged.** When an agent tries to record a rule that conflicts with a current one, such as an allow and a deny for the same actor and action, Kibi refuses the write and names the conflict. The commit gate runs the same checks before anything is committed. The [inference rules](../reference/inference-rules.md) list what is checked.

## What you do

1. Run the [quick start](quick-start.md) once per repository. The setup prompt works in any agent that can run commands.
2. Connect each agent your team uses, or install its plugin.
3. Keep prompting as usual. When an agent's change conflicts with a recorded requirement, it asks you instead of silently picking one.

## Related

- [Enforce the rules in AGENTS.md](use-case-agents-md.md)
- [Prove that an agent's change meets a requirement](use-case-prove-changes.md)
- [Kibi compared with other approaches](compare.md)
