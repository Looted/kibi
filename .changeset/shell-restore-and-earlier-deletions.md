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

**Fewer false warnings on shell commands.** `git restore` of a `.kb/` file and removing a `.kb/` path that was never there get no warning about hand edits; a host that reports a command only after it ran still warns about the removal. <!-- test: packages/agent-core/tests/shell-kb-and-deletions.test.ts::get no warning: %s --> A file deleted before a command ran is no longer counted as that command's deletion where the host reports the command before it runs. <!-- test: packages/agent-core/tests/shell-kb-and-deletions.test.ts::is not taken for the command's own: %s --> <!-- test: packages/dsh/tests/session.test.ts::is not taken for the call's own -->
