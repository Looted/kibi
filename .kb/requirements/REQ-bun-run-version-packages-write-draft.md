---
title: bun run version-packages must write draft release notes from the pending changesets to…
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
  approved_by: maintainer
  recorded_at: '2026-12-09T00:01:07.245Z'
rationale: The release pull request edits a generated draft instead of rebuilding the notes by hand, and the GitHub release becomes readable without pasting the notes into it.
semantic_text: bun run version-packages must write draft release notes from the pending changesets to releases/notes/YYYY.M.N.md before it consumes them, and the kibi@YYYY.M.N GitHub release body must start with that file when it exists.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9cea4dbda1fa79afbce6331a65f128d632a1efc9a82faecf4bc2e32abf980fe3
semantic_inventory:
  - claim_key: CLAIM-1321D43295B272FD
    claim_text: bun run version-packages must write draft release notes from the pending changesets to releases/notes/YYYY.M.N.md before it consumes them, and the kibi@YYYY.M.N GitHub release body must start with that file when it exists
    role: normative
    status: modeled
    span:
      start: 0
      end: 221
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-1321D43295B272FD
id: REQ-bun-run-version-packages-write-draft
type: req
pair_reviews:
  - with: REQ-each-pending-changeset-open-body-release
    verdict: no_conflict
    separated_by: REQ-each-pending-changeset-open-body-release says what a changeset must carry and what release:check refuses; this requirement says what version-packages and the GitHub release do with those entries, so neither can make the other false.
    claims:
      - claim_key: CLAIM-1321D43295B272FD
      - claim_key: CLAIM-9D4E4B0D7DD2C8DA
    origin:
      kind: agent
      ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
      approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
required_evidence: tested
---
bun run version-packages must write draft release notes from the pending changesets to releases/notes/YYYY.M.N.md before it consumes them, and the kibi@YYYY.M.N GitHub release body must start with that file when it exists.

## Context

The release pull request edits a generated draft instead of rebuilding the notes by hand, and the GitHub release becomes readable without pasting the notes into it.
