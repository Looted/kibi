---
"@getkibi/agent-core": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Level and evidence warnings see patches with absolute paths.** An `apply_patch` call whose file header is an absolute path inside the project now gets the warning about a changed Kibi level or a lowered `required_evidence`, as a header relative to the project root already did.

- A header may name its file absolutely or relative to the project root; a file outside the project matches nothing. <!-- test: packages/agent-core/tests/level-guard.test.ts::a patch header may name its file absolutely or relative to the root -->
