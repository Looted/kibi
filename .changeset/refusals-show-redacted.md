---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**A refused write shows `<redacted>` in place of a secret.** <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::shows <redacted> on both routes, the words beside it kept --> Its message, its retry and its usage record show `<redacted>` in place of each value Kibi reads as a secret, and the words beside it stay. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::shows <redacted> on both routes, the words beside it kept --> A copy of such a value in another field of the call shows it too. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::leaves no copy of it in another field, on both routes -->

Usage records write `<redacted>` where they wrote `[REDACTED]`. <!-- test: packages/mcp/tests/diagnostics-helpers.test.ts::redacts secret-like keys recursively without mutating input -->
