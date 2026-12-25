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

**A secret value is no longer written into the knowledge base.** A knowledge write or a staged `.kb/` file that holds a recognizable password, token or key is refused with `CREDENTIAL_VALUE_IN_KNOWLEDGE`, naming the record and the field and not the value; write `<redacted>` in its place. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::kibi upsert refuses it, naming the field and not the value --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::blocks the commit, naming the file, record and field -->

`kibi upsert` (also as a dry run and with planned facts) and `kibi record` refuse it, over the command line and over MCP. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::kibi upsert refuses it, naming the field and not the value --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a dry run says the payload is invalid and writes nothing --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::kibi record refuses it --> <!-- test: packages/mcp/tests/server/credential-value-refusal.test.ts::the kibi-mcp server refuses an upsert and a record that hold a secret value --> `kibi apply-plan` refuses a bootstrap plan whose cited claim quotes a secret, before its first write. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::refuses the plan before its first write and its journal --> `kibi check --staged`, the pre-commit gate, refuses a knowledge file edited by hand. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::blocks the commit, naming the file, record and field --> Approval and review records are refused the same way. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::approvals and firm-edit reviews refuse it --> The retry a refusal offers carries `<redacted>` where the value was, and the diagnostic usage log does not keep it. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a refused call offers a retry with a placeholder for the value --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::the diagnostic usage log keeps the refusal and not the value -->

Recognizable means a value's shape: issued key and token formats, a password in a URL, a private key block, a strong value given to a name such as `password`, `token`, `api_key`, `DB_PASS` or `--db-password=`, or to `curl -u`, and long random tokens. Words about passwords, digests, ids and `<redacted>` are written as before, and so are base64 of ordinary text, the hash in an asset's file name, AWS's documented example keys and a value marked `(example)`. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::words about secrets, digests and placeholders are written --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::documented examples are written -->

Issued keys, URL passwords and private keys are also refused in an id, a source, a relationship end and a staged file's path, and no refusal repeats them. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::an issued key in an id is refused without being repeated --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::an issued key as a relationship target is refused --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::a token in a source address blocks the commit --> `kibi compile-intent` and `kibi plan-bootstrap` refuse such input before they store or return a plan, and a `kibi supersede` refusal offers a retry with `<redacted>`. <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::compile-intent refuses it and stores no plan --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::plan-bootstrap refuses the claim that quotes it --> <!-- test: packages/cli/tests/consumer/knowledge-write-credential-values.test.ts::supersede offers a retry with a placeholder -->

**Limit:** a secret written in ordinary words, or with a shape Kibi does not know, is not detected.
