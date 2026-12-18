---
title: The unit-coverage run must fail when merged line coverage is below the stored floor
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T15:44:54.473Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: The floor only moves up, so coverage cannot slide while the repository works toward 100%.
semantic_text: The unit-coverage run must fail when the merged unit line coverage is below the floor stored in scripts/coverage-floor.json, and must report how far coverage is from 100%.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b6e6ec7d0ef917e5bc15b9cd5dafa9fda33ede05355095fb1c4f19f06ef2de03
semantic_inventory:
  - claim_key: CLAIM-9D7417EB8EAC63AC
    claim_text: The unit-coverage run must fail when the merged unit line coverage is below the floor stored in scripts/coverage-floor.json, and must report how far coverage is from 100%
    role: normative
    status: modeled
    span:
      start: 0
      end: 170
    subjects:
      - kibi.ci.unit_coverage_floor
logic_claims:
  - CLAIM-9D7417EB8EAC63AC
id: REQ-unit-coverage-run-fail-when-merged
type: req
required_evidence: tested
---
The unit-coverage run must fail when the merged unit line coverage is below the floor stored in scripts/coverage-floor.json, and must report how far coverage is from 100%.

## Context

The floor only moves up, so coverage cannot slide while the repository works toward 100%.
