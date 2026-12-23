---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/opencode": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"kibi-claude": minor
"kibi-zcode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
"kibi-vscode": minor
---

<!-- release: behaviour -->

**Kibi refuses a knowledge base written by a newer Kibi.** <!-- test: documentation/tests/e2e/packed/kb-schema-newer-refused.test.ts::refuses sync, check and status with the upgrade message --> A KB whose `.kb/manifest.json` records a schema newer than the Kibi you run (or a newer manifest format) is now refused by the CLI commands, the MCP tools and the agent hooks, which print one upgrade message. <!-- test: documentation/tests/e2e/packed/kb-schema-newer-refused.test.ts::refuses sync, check and status with the upgrade message --> <!-- test: documentation/tests/e2e/packed/kb-schema-newer-refused.test.ts::refuses every MCP tool but kb_skills, per call --> <!-- test: documentation/tests/e2e/packed/kb-schema-newer-hook-notice.test.ts::session start gives the agent the upgrade message --> The message reads: "This knowledge base uses Kibi schema N, but this Kibi supports schema M at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know." Before, only `kibi migrate` said so; `kibi sync` quarantined the records it could not parse, so a test lost its evidence without a word. Upgrade the CLI and the Kibi plugins together.

Technical summary: `@getkibi/agent-core/kb-schema` holds the supported schema (`SUPPORTED_KB_SCHEMA_VERSION`, pinned to the CLI's `LATEST_KB_SCHEMA_VERSION` by a unit test) and `newerKbSchemaRefusal`. The CLI checks in a root `preAction` hook before the command opens or compiles anything (so no first-use auto sync runs) and in `runJsonInvocation` for `--input` routes, which answer with the error envelope (`KB_SCHEMA_NEWER`, exit 1); it exempts `doctor` (a failing `.kb/ manifest` row), `skills`, `telemetry`, `usage-metrics`, `usage-remediation` and `engine`, and `--kb` dependencies are checked too. `kibi migrate` prints the same message. MCP checks on every call in `addTool`, before any session Prolog or store work, and exempts `kb_skills`. In an opted-in workspace the Claude, Codex, Cursor, ZCode, Antigravity and Vibe hooks build nothing from the KB and stay silent except that session start (and, where the host keeps session state, the first prompt, once) carries the message; the OpenCode plugin wraps its hooks the same way, adds the message to each turn's system prompt, and logs a refused background sync as an error; the VS Code extension shows the message and registers no KB views. <!-- test: documentation/tests/e2e/packed/kb-schema-newer-hook-notice.test.ts::session start gives the agent the upgrade message --> <!-- test: documentation/tests/e2e/packed/kb-schema-newer-hook-notice.test.ts::tool hooks build nothing from the knowledge base -->
