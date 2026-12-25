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

<!-- release: behaviour -->

**A refused secret costs only the value.** <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the rest of the statement --> The retry offered with `CREDENTIAL_VALUE_IN_KNOWLEDGE` replaces the secret value alone with `<redacted>`, at every place the call writes it, and keeps the rest of each field; the message says the same. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the rest of the statement --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry replaces every copy of the value -->

Kibi now writes public keys and certificates, key fingerprints, secret-manager references that hold no secret value, inline `data:` images, fonts, PDFs and plain text with no secret, placeholder keys made of `X` or `0` and long identifiers made of words marked by case or a separator. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a public key line is written -->

It now refuses a secret written as an XML setting or element, a Markdown table row, a `.netrc` entry or a password given to `docker login` or `mysql`, an all-hex value or a quoted phrase given to a secret's name, and more issued token formats. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a netrc line is refused -->

A secret query parameter in a `source` or `links` address is refused too, also in a `source:` line edited by hand. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a secret parameter in a source line blocks the commit -->
