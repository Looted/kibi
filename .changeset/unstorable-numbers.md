---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**A number the store cannot hold is refused by name.** <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::upsert refuses value_int (int) 1e21 as not retryable --> `kibi upsert` refuses an infinity in any field, and in an integer field such as `value_int` or `predicate_arity` an integer outside -9007199254740991 to 9007199254740991, with `retryable: false`. <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::upsert refuses value_int (int) 1e21 as not retryable --> A `value_number` that is a huge whole number is still stored as a float. <!-- test: packages/cli/tests/extractors/markdown-mutation.test.ts::keeps value_number: 1e21 -->

An integer such as `value_int: 9007199254740992` used to be accepted by upsert and by sync. `kibi sync` now quarantines only the Markdown source that holds one, and its message names the field and the value. <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::sync quarantines a source holding an unsafe integer and compiles the rest --> To bring the entity back, write an integer in that range, or, where a rounded value will do, state it as a `value_number` with `value_type: number`, then run `kibi sync` again.
