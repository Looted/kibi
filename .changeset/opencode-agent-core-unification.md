---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**OpenCode reads every Kibi language and keeps announcing signoff views.** The plugin now classifies an edited file with the same rules as the other hosts, reads flow-style `.kb/symbols.yaml` entries, and parses the manifest again only after it changes. <!-- test: packages/opencode/tests/agent-core-unification.test.ts::a symbols manifest is read again after it changes, and a repeated key keeps its links -->

Technical summary:

- `analyzePath` uses `classifyPath` from `@getkibi/agent-core`, and a file in a nested checkout such as `.worktrees/` is not classified for the enclosing workspace. <!-- test: packages/opencode/tests/agent-core-unification.test.ts::analyzePath classifies all Kibi languages via agent-core and excludes nested .worktrees/ -->
- Reclassified paths: source files in the other supported languages, `.sh`, `.pl`, `.css`, `.html`, `.vue` and `.mjs` among them, are now code. Code files under `docs`, `documentation`, `build`, `out`, `target`, `vendor` and the other generated or vendored directories are no longer code. Files under a `test`, `tests`, `spec`, `specs`, `e2e` or `fixtures` directory outside `src` are now tests.
- `parseSymbolsYaml` parses with `yaml`, keeping the last value of a repeated key.
- The TUI watches the signoff directory with `fs.watch`, and polls again after a watcher error.
