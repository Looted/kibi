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
"@getkibi/opencode": patch
---

<!-- release: behaviour -->

**Checking the index or a commit range no longer settles your pending edits.** Agent hosts counted `kibi check --staged` and `kibi check --base`, and the same requests to `kb_check`, as a check of the files just edited, so the reminder for them was lost. <!-- test: packages/claude/tests/kb-tools.test.ts::an MCP check of a commit range or the index covers no edit --> <!-- test: packages/codex/tests/hook-runner.test.ts::Stop still reminds after a kb_check of %o, which judges none of the edit --> <!-- test: packages/opencode/tests/kb-tool-event-dry-run.test.ts::does not count a kb_check of the index or a commit range as the check -->
