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
"@getkibi/opencode": patch
---

<!-- release: fix -->

**An example address with an e-mail in its query is written.** An address whose password is a placeholder, such as `https://user:pass@host?redirect=mailto:a@b.com`, is written although a named parameter of its query or fragment holds a second `@`, and it does not block a commit. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::an address with a second @ behind a placeholder is written --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a placeholder address with a second @ does not block -->

Behind any other password, everything up to the last `@` before the first `/` is read as the password, so the retry replaces all of it. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry leaves no part of a password that reads as a host and query -->
