---
"@getkibi/cli": patch
---

<!-- release: fix -->

**An in-place update or a supersede quotes the previous rationale.** `kb_upsert` now notes, when a requirement is updated in place with a different rationale, what its previous rationale and assumptions were, and, when a write supersedes a requirement, what the superseded requirement's recorded rationale was, and asks whether any assumption, scope limit or stopgap there still applies. Before, only stopgap sentences and `rests_on` entries were carried or flagged, so other assumptions in a rewritten reason were lost without a word.

Technical summary: `reasonNotes` takes `supersededIds`, read from the write's `supersedes` relationships by their `to` field, and adds `inPlaceAssumptionsNote` and `supersededAssumptionsNote`.
