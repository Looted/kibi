---
"@getkibi/agent-core": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**Three more refusals are counted as rejections.** Anonymous telemetry now records `RELATIONSHIP_ENDPOINT_MISSING`, `RELATIONSHIP_SELF_REFERENCE` and `LEVEL_DOES_NOT_CHECK_EVIDENCE` as `rejected` answers, like the other typed refusals, instead of as errors.
