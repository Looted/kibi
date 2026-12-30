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
---

<!-- release: fix -->

**Windows hook state no longer splits on the drive letter's case.** `c:\work` and `C:\work` now share one session state. <!-- test: packages/agent-core/tests/state-key-path.test.ts::is one for either case of a Windows drive letter -->
