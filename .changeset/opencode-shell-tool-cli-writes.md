---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**OpenCode v2's `shell` tool counts for CLI writes.** A rule recorded with `kibi record` (or any KB write through the CLI) in OpenCode's `shell` tool is now recognised like one in `bash`, so the session is not asked at idle to record a rule it already recorded.

Technical summary: `afterTool` in `decision-hooks.ts` reads the Kibi CLI operation from both `bash` and `shell`.
