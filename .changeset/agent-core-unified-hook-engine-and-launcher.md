---
"@getkibi/agent-core": minor
"@getkibi/claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/zcode": patch
---

<!-- release: new -->

**Unified `@getkibi/agent-core` `HookEngine`, secure `0o700` session state store, nested-worktree boundary guard, and typed `McpLauncher`.** Host adapters now share one canonical lifecycle engine and Node `>=22` baseline, and edits inside nested `.worktrees/` checkouts no longer trigger an enclosing workspace's Kibi hooks.

- Added `HookEngine`, `SessionStateStore` (`0o700` directory with symlink/UID validation, atomic writes, and re-edit invalidation of `impactCheckedPaths`), `isOwnedByWorkspace` (nested `.git`/`.kb/manifest.json` boundary isolation), and `resolveMcpLaunchPlan` in `@getkibi/agent-core`. <!-- test: packages/agent-core/tests/hook-engine-and-state-store.test.ts::handles Read EOF window, PreToolUse .kb guard, apply_patch, re-edit Stop gate, and nested worktree isolation -->
- Standardized `engines.node` to `>=22` across `@getkibi/agent-core`, `@getkibi/claude`, `@getkibi/codex`, `@getkibi/cursor`, and `@getkibi/zcode`.
