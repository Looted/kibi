---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/runtime": patch
"kibi-claude": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"kibi-zcode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
"@getkibi/opencode": minor
"@getkibi/openclaw": patch
"@getkibi/pi": minor
"@getkibi/dsh": minor
---

<!-- release: new -->

**Upgraded projects hear about plugins that fit them.** A project set up before an upgrade plans no bootstrap again, so `kibi status` (`kb_status`) and `kibi doctor` now name each optional plugin that fits and is neither activated nor declined, with why it fits and how to enable or decline it. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::kibi status names the plugin, why it fits and both answers --> <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::kibi doctor warns without failing --> Your agent hears the same offer at session start, or from the MCP server's instructions, once per workspace for each Kibi release, and asks you once. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::the first session hears it, and no later one of the same release --> <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::the MCP instructions carry it to a client without hooks, once --> An answer recorded in `package.json` `kibi.plugins` or `kibi.declinedPlugins` ends the offer. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::an answered offer is not shown again --> While `package.json` exists but cannot be read as configuration, such as with conflict markers or a list of the wrong type, nothing is offered. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::a package.json that cannot be read offers nothing and records nothing --> The tree-sitter plugin is offered there too, naming the languages it found. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::hears it at session start, after a plugin's server started first --> <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::hears it from a directly configured server's instructions --> Where a Kibi plugin's session-start hook carries the offer, the MCP server it starts leaves the offer to that hook. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::hears it at session start, after a plugin's server started first -->

GitHub Copilot, Kiro and other clients of the portable Agent Plugin hear it from its session-start hook, or from the server's instructions when they run no hooks. <!-- test: packages/cursor/tests/agent-plugin-hook-runner.test.ts::offers a plugin that fits at session start, once per release --> <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::starts the project's own @getkibi/mcp --> Pi and DeepSeek Harness agents read it in the session brief. <!-- test: packages/pi/tests/hooks.test.ts::comes with the first brief, once per release --> <!-- test: packages/dsh/tests/session.test.ts::carries the plugin offer in the first brief, once per release -->

An OpenClaw agent reads it in the session brief the plugin adds for each project. <!-- test: packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts::an OpenClaw Gateway's first brief carries it, once --> <!-- test: packages/openclaw/tests/warnings.test.ts::the first brief offers a fitting plugin once per Kibi release -->

**Jev is offered next to the local semantics plugin.** Where five or more prose documents exist, `@getkibi/plugin-jev` is offered as an alternative to `@getkibi/plugin-local-semantic`. It calls the TypeSafe service, so an agent that finds no `TYPESAFE_API_KEY` declines it without asking you; declining Jev leaves the local plugin on offer. <!-- test: packages/cli/tests/consumer/plugin-offer-jev.test.ts::offers Jev beside local semantics, and keeps local semantics once Jev is declined -->
