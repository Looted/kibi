---
"@getkibi/pi": minor
---

<!-- release: new, highlight -->

**Kibi has a package for the Pi coding agent.** Install `@getkibi/pi` with `pi install npm:@getkibi/pi` in a project that already has Kibi: Pi sessions get the session brief, the requirements linked to the code they read and edit, the Kibi MCP tools and the bundled skills.

The extension only adds context. It never blocks or prompts for a tool call, stays silent in directories without `.kb/`, and a failure of its own leaves Pi as it was.

- The project's own `kibi-mcp` is registered with Pi's MCP client, only in a trusted project. <!-- test: packages/pi/tests/hooks.test.ts::is the project's own kibi-mcp, its tools declared to the model -->
- A read, a search and a shell read of linked code carry its requirements. <!-- test: packages/pi/tests/hooks.test.ts::come with a read, a grep and a shell read of linked code -->
- An edit of firm code carries the ask-first notice and is not blocked. <!-- test: packages/pi/tests/hooks.test.ts::of firm code are never blocked, and carry the ask-first notice -->
- The end-of-turn reminder continues the run once. <!-- test: packages/pi/tests/hooks.test.ts::continues the run once, then lets it settle -->
