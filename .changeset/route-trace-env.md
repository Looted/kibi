---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"@getkibi/opencode": patch
"kibi-vibe": patch
---

<!-- release: internal -->

**The CLI, the MCP tools and the host hooks can record the route a call entered.** With `KIBI_ROUTE_TRACE` set to a directory, each entry appends one JSON line (route kind, name, process id, and the `test` that was running when a test runner names one) to a file there; with it unset the entry does one environment lookup and writes nothing. A test run uses it to show that a test entered a public route, and the Mistral Vibe hook scripts record theirs too.
