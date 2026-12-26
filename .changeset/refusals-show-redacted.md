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

**A refused write shows `<redacted>` in place of a secret.** <!-- test: packages/cli/tests/operations/input-forms.test.ts::names by its field a value secret only under that name --> Its message, its retry and its usage record show `<redacted>` in place of each value Kibi reads as a secret, and the words beside it stay. <!-- test: packages/cli/tests/operations/input-forms.test.ts::never prints a long value that starts with a secret -->

Usage records write `<redacted>` where they wrote `[REDACTED]`. <!-- test: packages/mcp/tests/diagnostics-helpers.test.ts::redacts secret-like keys recursively without mutating input -->
