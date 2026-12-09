---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**Refused requirement models and fact links count as rejections, not crashes.** `kb_model_requirement` with no source, a partial claim, or an operator that does not fit its value, and a `constrains` or `requires_property` link to the wrong kind of fact, now fail as typed, non-retryable rejections (`VALIDATION_FAILED`, `INVALID_RELATIONSHIP`) with the same messages and the rule and field they broke. Anonymous telemetry records them with status `rejected` and that code instead of `error`.
