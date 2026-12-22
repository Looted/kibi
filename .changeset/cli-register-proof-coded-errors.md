---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Coded errors for invalid `kibi prove` selectors and `--command` values.** Conflicting or missing `kibi prove` selectors and malformed `kibi proof inspect --command` values now throw `OperationError("VALIDATION_FAILED", ..., false)` with the same messages instead of plain `Error` instances, so callers and telemetry classify them as non-retryable validation failures. <!-- test: packages/cli/tests/cli-failure-categories.test.ts::kibi migrate --yes and proof CLI flag validations record rejected telemetry categories -->
