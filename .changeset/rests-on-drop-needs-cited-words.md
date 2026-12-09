---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**Dropping what a replaced requirement rested on needs the person's words.** `kb_upsert` now refuses a requirement that supersedes others and sets `rests_on` (including `[]`) while leaving out something they rested on, unless `origin.ref` is present and changed by that write. The message quotes each item left out; keep it in `rests_on`, or cite the person's words saying it no longer holds in `origin.ref`.

What a requirement rested on is its `rests_on` entries and the stopgap sentences of its recorded reason. The refusal is a `VALIDATION_FAILED` rejection with rule `rests_on_drop_uncited`; a dry run reports it as `valid: false`, and nothing is stored. A write that sets no `rests_on` is not refused: it carries them over.
