---
"@getkibi/core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/opencode": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
---

<!-- release: new -->

**Tests can record the inputs they ran.** `kibi proof explain` and `kibi coverage --cases` now show which tests observed each edge case and surviving claim mutant of a typed claim, and any observation that contradicts the claim. The report changes no proof status.

Technical summary: `kibi prove` gives each integration an empty directory named by `KIBI_PROOF_CASE_WITNESSES`, and a test appends one `kibi.case-witness.v1` JSON line per observation (`subject`, `property`, `value`, `outcome` of `success`, `rejection` or `error`, an optional `fact` and an optional `steps` trace) from any language, or calls `recordCaseWitness` from `@getkibi/cli/proof-certificates`, which does nothing outside `kibi prove`. Kibi stores each test's observations on its receipt as `case_witnesses` (deduplicated, sorted, at most 500). A malformed line, or a line for a test outside the run, is listed in the run's `case_witness_rejections` and never fails the proof.

For a fresh, passed receipt at any scope, each edge case row gains `witnessedBy`, each surviving mutant gains `witnessedBy` when a test observed a value the claim and the mutant decide differently, and an observation whose outcome the claim does not predict is listed in `contradictingWitnesses`. The reports print "Tests observed N of M rejection cases" and each contradiction. Observations change no proof status, gap or decision.

Receipts that carry `case_witnesses` need KB schema 22 (see the schema 22 changeset): run `kibi migrate`, and upgrade every Kibi on the project first.
