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

<!-- release: behaviour -->

**The local semantic plugin is no longer offered.** Bootstrap planning, `kibi status`, `kibi doctor` and session-start notes do not suggest `@getkibi/plugin-local-semantic` until its model is good enough to be switched on. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::never offers local semantics, whatever documents the repository holds --> You can still install it by hand; run its capabilities in `shadow` mode, and if your `package.json` has `replace` or `augment` for them, change those to `shadow`. <!-- test: packages/plugin-local-semantic/tests/local-semantic.test.ts::activates every capability in shadow mode in the README example -->
