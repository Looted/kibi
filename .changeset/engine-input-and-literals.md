---
"@getkibi/cli": patch
"@getkibi/core": patch
---

<!-- release: behaviour -->

**Bad input is answered as bad input, and text is stored as written.**

Technical summary:

- A fact `subject_key` or `property_key` that is empty or holds a space, a control or format character or an `=` sign is now refused, and neither the message nor the input offered to send again repeats the value. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a key that is not shaped like a key is refused without repeating it --> A key sent as the stored fact already holds it is not judged again.
- A recognizable secret value in either field is refused with `CREDENTIAL_VALUE_IN_KNOWLEDGE`. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a key that is not shaped like a key is refused without repeating it -->
- A string shaped like a Prolog typed literal reads back as that string. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::text shaped like a typed literal reads back as the same text --> A value that an old Kibi release wrapped in a literal by mistake now reads as the wrapped text; write the field again to fix it.
- An upsert of front matter written as one flow mapping (`{a: 1, b: 2}`) rewrites only the keys it changes, so its timestamps stay as written. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::an upsert of flow front matter changes only what it changes -->
- A missing `mode` or `action` field, a plan hash with no stored plan, an invalid migration apply call and invalid logic IR are now `VALIDATION_FAILED`, with exit code 2 on the CLI. <!-- test: packages/cli/tests/consumer/engine-input.test.ts::input checks answer with VALIDATION_FAILED -->
- A write that the store's schema or relationship rules refuse is not retryable and says which rule, where some answered `Query failed`; one that comes from the store itself is `VALIDATION_FAILED` (exit code 2). <!-- test: packages/cli/tests/consumer/engine-input.test.ts::a write the store's rules refuse is a rejection that says which -->
- A JSON request to the engine that names one key twice is answered with `invalid_params`.
