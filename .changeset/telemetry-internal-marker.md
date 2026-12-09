---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: internal -->

**Telemetry events say whether they come from internal use.** Anonymous telemetry events carry an `internal` flag, set from the `KIBI_TELEMETRY_INTERNAL` environment variable (`1`, `true` or `yes`; anything else, or unset, sends `false`), so maintainer and benchmark runs can be filtered out of usage figures. Whether events are recorded, the channel and every other field are unchanged.
