---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi doctor` honors `HOME` and `USERPROFILE` when scanning host plugin installs.** `findHostPluginInstalls` now resolves the default home directory from `HOME` (and `USERPROFILE` first on Windows) before falling back to `os.homedir()`, so sandboxed environments and custom `HOME` overrides do not leak host-level OpenCode, Codex, or Cursor plugin installs. <!-- test: packages/cli/tests/plugins/host-plugin-install.test.ts::kibi doctor --format json reads host plugin installs from HOME -->
