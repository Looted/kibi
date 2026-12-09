---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi query` failures say why in telemetry.** A `kibi query` with no type, `--source` or `--relationships`, or with an invalid type, now reports a `rejected` outcome with `MISSING_INPUT` or `VALIDATION_FAILED`. A failure while running the query reports its error code or class, so it no longer shows as an error with no category.
