---
"@getkibi/cursor": minor
"@getkibi/agent-core": patch
"kibi-vibe": patch
---

<!-- release: added, highlight -->

**The portable Agent Plugin now carries hooks, so GitHub Copilot, Kiro and other Agent Plugins clients get requirement context.** The build at `agent-plugin/` moves to Agent Plugins 1.1.0 and adds `hooks.json` with a self-contained handler. <!-- test: packages/cursor/tests/agent-plugin.test.ts::hooks.json conforms to the Agent Plugins 1.1.0 hooks schema -->

The session starts with the Kibi brief, a prompt that states a rule gets the capture note, reads, edits and shell commands bring the requirements behind the code, and the agent is reminded once before stopping. The hooks act only where `.kb/` exists and never block or approve a tool call. <!-- test: documentation/tests/e2e/packed/agent-plugin-hooks.test.ts::E2E: portable Agent Plugin hooks > gives the session brief, the rule note and the requirement behind a read -->
