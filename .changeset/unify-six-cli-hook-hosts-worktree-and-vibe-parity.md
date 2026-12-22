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

**Nested-worktree boundary isolation across all 6 CLI-hook hosts and Mistral Vibe `HookEngine` parity.** `canonicalizeWorkspacePath` and `toWorkspacePath` now exclude files inside nested `.git` or `.kb/manifest.json` worktrees so edits inside `.worktrees/*` never trigger an enclosing checkout's hooks, and `kibi-vibe` now delegates `pre_tool`, `post_tool`, and `stop` checks to `@getkibi/agent-core`'s `HookEngine`.

- Wired `isOwnedByWorkspace` into `canonicalizeWorkspacePath` in `@getkibi/agent-core` and rebuilt the six CLI-hook host bundles (`antigravity`, `claude`, `codex`, `cursor`, `vibe`, `zcode`) so nested `.worktrees/` paths are excluded by the shared path policy. <!-- test: packages/agent-core/tests/six-host-worktree-and-vibe-parity.test.ts::canonicalizeWorkspacePath and toWorkspacePath exclude nested .worktrees/<branch> files across all 6 hosts -->
- Added `vibeHookEngineDecision` in `packages/vibe/src/guard.ts` delegating direct-`.kb/` PreToolUse guard, edit tracking, and Stop unchecked-edit checks to `createHookEngine`. <!-- test: packages/agent-core/tests/six-host-worktree-and-vibe-parity.test.ts::vibeHookEngineDecision enforces direct-.kb block, nested worktree isolation, and Stop unchecked-edit gate -->
