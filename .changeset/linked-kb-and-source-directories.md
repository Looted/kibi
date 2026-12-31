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

**Hooks now speak about a `.kb` or source directory that is a symlink out of the workspace.** An edit under a linked `.kb`, or under a linked directory the knowledge base records code in, gets the same notes as one inside the workspace. <!-- test: packages/agent-core/tests/workspace-ownership.end-to-end.test.ts::owns .kb and a source directory with recorded code --> Other links out of the workspace stay ignored. <!-- test: packages/agent-core/tests/workspace-ownership.end-to-end.test.ts::leaves other links out, and further links below, unowned -->
