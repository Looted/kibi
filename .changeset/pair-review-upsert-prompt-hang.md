---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Upsert no longer hangs with pair reviews on SWI-Prolog 9.0.** `kibi upsert` of a requirement with pair reviews no longer stalls on SWI-Prolog 9.0. The check that finds reviews naming a requirement `kibi check` never pairs called `json_write` unqualified, so the engine's toplevel waited on a "correct to json:json_write?" prompt that nothing answered, and the write timed out.
