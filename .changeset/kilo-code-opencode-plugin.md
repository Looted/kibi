---
"@getkibi/opencode": patch
---

<!-- release: new -->

**The OpenCode plugin runs in Kilo Code CLI.** Install it in the project and re-export it from `.kilo/plugin/kibi.js`, as the install guide shows. Kilo no longer gets a warning that the tool and session hooks are missing when they are running <!-- test: packages/opencode/tests/load-state.test.ts::a second copy of the module sees the first copy's mark -->, and an entry in `kilo.json` is found by the updater, which says when a newer version is published.

Technical summary: the mark that the v1 entry ran is held on `globalThis`, so a second installed copy of the package sees it. The updater reads `kilo.json`, `kilo.jsonc` and `.kilo/` configuration and leaves Kilo's package cache alone.
