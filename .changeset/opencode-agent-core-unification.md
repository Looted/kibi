---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**Unified `@getkibi/opencode` path classification, YAML symbol parsing, `fs.watch` signoff watching, and safe auto-update cache invalidation.** OpenCode now classifies all Kibi languages through `@getkibi/agent-core`, parses flow-layout `.kb/symbols.yaml` via `yaml` v2, watches signoff updates via `fs.watch`, and no longer deletes shared `~/.cache/opencode/bun.lock` files during auto-update.

- Delegated `analyzePath` in `packages/opencode/src/path-kind.ts` to `@getkibi/agent-core/path-policy` (`classifyPath`) and `isOwnedByWorkspace`, replacing the 5-extension list and excluding nested `.worktrees/` paths. <!-- test: packages/opencode/tests/agent-core-unification.test.ts::analyzePath classifies all Kibi languages via agent-core and excludes nested .worktrees/ -->
- Replaced regex `parseSymbolsYaml` in `packages/opencode/src/file-entity-links.ts` with `yaml` v2 parsing, switched `watchSignoff` in `packages/opencode/src/tui.tsx` to `fs.watch`, and preserved shared `bun.lock` files in `invalidateKibiOpencodePackage`. <!-- test: packages/opencode/tests/agent-core-unification.test.ts::invalidateKibiOpencodePackage preserves shared OpenCode cache bun.lock files -->
