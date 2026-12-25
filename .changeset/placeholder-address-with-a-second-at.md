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

**An example address with an e-mail in its query is written.** An address whose password is a placeholder, such as `https://user:pass@host?redirect=mailto:a@b.com`, is written although a second `@` follows in its query or fragment, and it does not block a commit. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::an address with a second @ behind a placeholder is written --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a placeholder address with a second @ does not block -->

Where the password is a real one and a query with a named parameter follows the host, the retry keeps the host and the query. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the host in front of a query -->
