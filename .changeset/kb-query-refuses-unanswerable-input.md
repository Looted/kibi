---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**`kb_query` refuses an input it cannot answer with a `VALIDATION_FAILED` error that callers can branch on.** An unknown `type`, `includeBody` without an `id`, a typed fact filter that does not apply to the question (`factKind` with `predicate`, `propertyKey` without `subjectKey`, a filter with no `predicate`, `subjectKey` or `factKind`, `where` with `args`, `id` with a typed filter), an empty `predicate`, `subjectKey` or `namespace`, a negative or non-numeric `limit` or `offset`, and an `offset` beyond 9007199254740991 now answer with the error code `VALIDATION_FAILED` (not retryable) in the error envelope of the CLI JSON route and of the MCP tool, with a message that names the field to change. They used to surface as a plain "Query execution failed: ..." error that usage reports counted as a handler failure, or as `OPERATION_FAILED`; a negative or non-integer `offset` reached the engine and failed there. A `limit` above 9007199254740991 is still accepted and answers with the largest page, as before. A fractional `limit` or `offset` is cut to its whole part on every path, and the result text reports the values the query used. Any other failure inside the query keeps the error underneath as its cause, so reports tell different crashes apart, and an error that carries its own Kibi code (`GIT_REQUIRED`, a branch refusal) passes through with that code instead of being wrapped. The CLI `kibi query` command shares the same path.
