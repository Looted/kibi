---
"@getkibi/agent-core": patch
"kibi-claude": patch
"kibi-antigravity": patch
"@getkibi/codex": patch
"kibi-zcode": patch
"@getkibi/cursor": patch
---

<!-- release: fix -->

**Stop reminders no longer drop the files they had no room to name.** A file the reminder left out is named at the next stop. <!-- test: packages/claude/tests/hook-runner.test.ts::names the files it left out at the next stop --> <!-- test: packages/codex/tests/hook-runner.test.ts::names the files it left out at the next stop --> <!-- test: packages/antigravity/tests/hook-runner.test.ts::names the files it left out at the next stop --> <!-- test: packages/zcode/tests/hook-runner.test.ts::names the files it left out at the next stop --> <!-- test: packages/cursor/tests/hook-runner.test.ts::names the files it left out at the next stop -->
