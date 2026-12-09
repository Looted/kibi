---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kb_record` no longer demands modeling at level remember.** At level remember, `kb_record` no longer marks the `kb_model` step for unmodeled claims as required: `kb_check` does not block on it there. The step is required only where the evidence floor, which `kb_check` enforces at level test, needs the claims grounded first.
