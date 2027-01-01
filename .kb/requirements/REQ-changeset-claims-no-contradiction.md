---
title: Two pending changesets that take opposite sides of one error code or one pair of named subjects must fail the pre-commit hook, bun run release:check and CI
status: open
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:39:08.036Z'
semantic_text: Two pending changesets that take opposite sides of one error code or one pair of named subjects must fail the pre-commit hook, bun run release:check and CI.
rationale: Two changesets of one release said opposite things about the same behaviour and each looked right alone; comparing the pending changesets with each other is the only place the contradiction shows.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5b5fbac98fe0fa0528f5ff4ba2b05c1d2d14e10b30bea4dc835120e25a4a52ae
semantic_inventory:
  - claim_key: CLAIM-2F58757996FEE654
    claim_text: Two pending changesets that take opposite sides of one error code or one pair of named subjects must fail the pre-commit hook, bun run release:check and CI
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-2F58757996FEE654
id: REQ-changeset-claims-no-contradiction
type: req
---
Two pending changesets that take opposite sides of one error code or one pair of named subjects must fail the pre-commit hook, bun run release:check and CI.

## Context

Two changesets of one release said opposite things about the same behaviour and each looked right alone; comparing the pending changesets with each other is the only place the contradiction shows.
