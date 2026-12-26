---
"@getkibi/agent-core": patch
"kibi-claude": patch
"kibi-antigravity": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/dsh": patch
"@getkibi/openclaw": patch
"@getkibi/pi": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Checking the index or a commit range no longer settles your pending edits.** Agent hosts counted `kibi check --staged` and `kibi check --base`, and the same requests to `kb_check`, as a check of the files just edited, so the reminder for them was lost. <!-- test: packages/claude/tests/kb-tools.test.ts::an MCP check of a commit range or the index covers no edit -->
