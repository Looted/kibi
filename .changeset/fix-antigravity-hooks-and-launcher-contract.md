---
"@getkibi/agent-core": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Antigravity multi-edit hook guard, launcher EPIPE handling, and real-workspace host CI contract.** Antigravity now catches firm-requirement edits made through multi-edit `edit_file({ Edits })` calls, MCP launchers exit cleanly on client `stdout` EPIPE instead of crashing, and symbol-only `implementedBy` upserts no longer trigger false `Stop` signoff blocks.

Technical summary:
- Normalized `edit_file({ Edits: [{ Target, Replacement }] })` in `packages/antigravity/src/hook-runner.ts` so multi-edit calls resolve symbol focus and firm-edit warnings.
- Added `stdout` error handling in `proxyKibiMcp` across `antigravity`, `claude`, `codex`, and `zcode` MCP launchers so client disconnects exit cleanly.
- Updated `isRequirementUpsert` in `@getkibi/agent-core` to ignore symbol-link-only `implementedBy` upserts, and added `antigravity` and `vibe` to telemetry source-package recognition.
- Updated Antigravity's `SessionStart` MCP server hint to `antigravity_kibi` and prepended `~/.bun/bin` in `packages/antigravity/bin/run-node.sh`.
- Added a real-workspace multi-host MCP launcher contract test in CI (`packages/agent-core/tests/host-launchers-real-workspace.test.ts`) and prevented silent CI skips in `packages/vibe/tests/launcher-contract.test.mjs`.
