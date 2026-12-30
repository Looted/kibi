---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
"@getkibi/openclaw": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
"@getkibi/plugin-local-semantic": patch
---

<!-- release: internal -->

**The unreleased local semantic plugin offer is removed.** Bootstrap planning, `kibi status`, `kibi doctor` and session-start notes do not suggest `@getkibi/plugin-local-semantic`. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::never offers local semantics, whatever documents the repository holds -->
