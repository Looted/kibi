---
title: The CI unit-coverage merge job must fail a pull request that adds or changes an uncovered executable line
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T15:29:24.613Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: Coverage had to be 100% but only a Codecov patch target existed, and Codecov is not part of the required check. Checking the lines a pull request adds inside the required CI job stops new uncovered code without an external service.
semantic_text: The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e4aca81b180ca8eae5b97b56171f038488b5cdec149bd6c3c8c43571256d4c7d
semantic_inventory:
  - claim_key: CLAIM-AACD1B3D013020CF
    claim_text: The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
    subjects:
      - kibi.ci.unit_coverage_gate
logic_claims:
  - CLAIM-AACD1B3D013020CF
id: REQ-ci-unit-coverage-merge-job-fail
type: req
pair_reviews: []
required_evidence: tested
---
The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests.

## Context

Coverage had to be 100% but only a Codecov patch target existed, and Codecov is not part of the required check. Checking the lines a pull request adds inside the required CI job stops new uncovered code without an external service.
