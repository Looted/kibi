---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
---

<!-- release: new -->

**Anonymous telemetry says why a proof run produced no receipts and which level `kibi init` chose.** A `kibi prove` run in which an integration produced no receipts now reports a fixed `failure_kind` (for example `runner_missing`, `report_missing`, `no_tests_matched` or `workspace_changed`), and the `kibi init` event reports the recorded `level` (`remember` or `test`). Both come from closed sets; the command, its output, paths and messages are never sent. See [Telemetry](docs/telemetry.md) for the full list.
