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

**A refused secret costs only its word.** <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the rest of the statement --> The retry offered with `CREDENTIAL_VALUE_IN_KNOWLEDGE` replaces each word that holds a secret value with `<redacted>`, keeping a name in front of it such as `password=`, and keeps the rest of the field. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the rest of the statement --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry leaves no part of a password with an @ in it --> The message's own advice, for a call you write yourself, is to put `<redacted>` in place of the value alone. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the rest of the statement -->

Where a `;` or `,` ends the word, or a `)` that closes a bracket opened before it, the mark is kept, as are the quotes around a quoted argument. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry keeps the mark that ends the value -->

The retry also replaces a copy of a value of six characters or more, other than one ordinary word, also inside a longer word, and also when the value had `…`, a full-width mark or another query parameter glued to it, and replaces a whole field where the end of a value cannot be told. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry replaces every copy of the value --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry replaces a copy of a value that text was glued to --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the retry replaces a copy of the value inside a longer word -->

An error that quotes a field name holding a secret replaces the whole word around the value, so it does not repeat a part of it. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a field name that holds a value is not repeated --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a field name loses the whole of the word that holds a value -->

Kibi now writes public keys and certificates, key fingerprints, secret-manager references that hold no secret value, inline `data:` images, fonts, PDFs and plain text with no secret, password placeholders in an address, quoted phrases that name a secret, placeholder keys made of `X` or `0` and long identifiers made of words marked by case or a separator. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a public key line is written --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a placeholder address and a named phrase are written -->

It now refuses a secret written as an XML setting or element, a Markdown table row, a `.netrc` entry or a password given to `docker login` or `mysql`, an all-hex value or a quoted phrase given to a secret's name, and more issued token formats. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a netrc line is refused --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a table row is refused -->

A secret query parameter in a `source` or `links` address is refused too, also in a `source:` line edited by hand. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a secret parameter in a source line blocks the commit -->
