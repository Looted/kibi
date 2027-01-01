---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/runtime": minor
"kibi-claude": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"kibi-zcode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
"@getkibi/opencode": minor
"@getkibi/openclaw": minor
"@getkibi/pi": minor
"@getkibi/dsh": minor
---

<!-- release: new -->

**Diagnostic logs can outlive the checkout.** With diagnostic mode on, set `KIBI_DIAGNOSTIC_DIR` to a folder such as `/shared/kibi-logs` and each run writes its own log file there, which the MCP server, the CLI and the host hooks share. <!-- test: packages/mcp/tests/diagnostic-dir-e2e.test.ts::the CLI, the MCP server and a host hook write one run file --> Set `KIBI_DIAGNOSTIC_RUN_KIND` to label a run's rows, for example `benchmark` or `test`.

### Technical summary

A run is one checkout on one machine until it logs nothing for six hours, or the temporary directory is cleared. Its file name is kept in a marker in a per-user folder under the temporary directory, published with a hard link so parallel processes agree on it. A marker folder that is a link, or that another user owns or can use, is ignored, and each process then keeps its own run. `usage-metrics`, `usage-remediation` and the telemetry diagnostics of `kibi check` start no run: they read the live run's file, or else the newest file of this checkout's name in the folder. Every row carries `run_kind` (`normal` by default), and `run_id` when the folder is set. Without the folder the log stays at `.kb/usage.log`. <!-- test: packages/mcp/tests/diagnostic-dir-e2e.test.ts::without KIBI_DIAGNOSTIC_DIR the log stays at .kb/usage.log -->
