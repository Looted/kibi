---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**A refused write hides every copy of a secret, and a malformed fact key is never repeated.** <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a refused write hides a copy of the secret glued to other text --> <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a warning names a stored malformed key instead of repeating it -->

Technical summary:

- A refusal now shows `<redacted>` for a copy of a secret that is glued to other text, in the message, the next call and a property name it offers to send again. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a refused write hides a copy of the secret glued to other text --> Before, a copy inside a longer word could be printed.
- A warning on a write of a fact whose stored `subject_key` or `property_key` is not shaped like a key names the field instead of repeating what it holds. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a warning names a stored malformed key instead of repeating it -->
- `kb_model` in mode `requirement` answers `VALIDATION_FAILED` to a `subjectKey` or `propertyKey` that holds an "=value" part or a control or format character, and `CREDENTIAL_VALUE_IN_KNOWLEDGE` to one that holds a recognizable secret value. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::kb_model screens the keys a claim is given -->
- A refused entity shape or planned fact is now `VALIDATION_FAILED`, with exit code 2 on the CLI. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a refused entity shape or planned fact is VALIDATION_FAILED --> Before, the exit code was 1.
