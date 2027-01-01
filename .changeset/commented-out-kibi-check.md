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

**A command in a shell comment no longer counts as run.** `echo hi # ; kibi check` is not a check, so the edit is still reported as unchecked. <!-- test: packages/agent-core/tests/comment-commands.test.ts::is no check: %s --> <!-- test: packages/agent-core/tests/comment-commands.test.ts::leaves an edit unchecked at stop -->
