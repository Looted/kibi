---
"@getkibi/agent-core": patch
"kibi-claude": patch
"kibi-antigravity": patch
"@getkibi/codex": patch
"kibi-zcode": patch
"@getkibi/cursor": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
"@getkibi/openclaw": patch
---

<!-- release: fix -->

**Editing a test script in package.json no longer reports a level change.** An in-place edit that names only a `test` script gets no note about the Kibi level. <!-- test: packages/agent-core/tests/level-guard.test.ts::says nothing for an edit that only names a test script: %s --> One that changes the level's value, or replaces the file, is still reported. <!-- test: packages/agent-core/tests/level-guard.test.ts::reports an in-place edit of the level's value: %s --> <!-- test: packages/agent-core/tests/level-guard.test.ts::reports a replaced file at the default level too -->
