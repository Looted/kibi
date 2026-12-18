---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**`kb_query` refuses an input it cannot answer instead of failing like a broken tool.** An unknown `type`, `includeBody` without an `id`, a typed fact filter that does not apply to the question (`factKind` with `predicate`, `propertyKey` without `subjectKey`, a filter with no `predicate`, `subjectKey` or `factKind`, `where` with `args`, `id` with a typed filter), an empty `predicate`, `subjectKey` or `namespace`, and a `limit` or `offset` that is negative, not a number or beyond 9007199254740991 now answer with a `VALIDATION_FAILED` refusal whose message names the field to change. They used to surface as a plain "Query execution failed: ..." error that usage reports counted as a handler failure; a negative or non-integer `offset` reached the engine and failed there. A fractional `limit` or `offset` is cut to its whole part on every path. Any other failure inside the query keeps the error underneath as its cause, so reports tell different crashes apart, and an error that carries its own Kibi code (`GIT_REQUIRED`, a branch refusal) passes through with that code instead of being wrapped. The CLI `kibi query` command shares the same path.
