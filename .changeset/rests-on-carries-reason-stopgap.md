---
"@getkibi/cli": minor
---

<!-- release: new -->

**A replacing requirement keeps the stopgap its predecessor's reason recorded.** A requirement that adds a `supersedes` link and sets no `rests_on` now keeps the stopgap sentences of the superseded requirement's recorded reason, as well as its `rests_on`, and the note says which came from the reason. The carry-over note, the left-out note and the stopgap notes are also returned in the result's `nextActions` (`kb_upsert` and `kb_record`), so a client that keeps only `status` and `nextActions` still reads them.

The sentences are the ones `stopgapSentences` picks (at most two per superseded requirement, strongest cue first). The carry also applies when a later upsert adds the `supersedes` link to an already created requirement, merged with its current `rests_on`. The `nextActions` entries are `{ operation: "kb_upsert", reason, required: false }`; `warnings` still carry the same text.
