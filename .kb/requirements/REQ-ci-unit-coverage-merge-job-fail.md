---
title: The CI unit-coverage merge job must fail a pull request when an added or changed executable line…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T15:29:24.613Z'
rationale: Coverage had to be 100% but only a 50% line floor and a Codecov patch target existed, and Codecov is not part of the required check. A repository floor that only moves up, plus a per-pull-request check on the lines it adds, stops coverage from sliding without depending on an external service.
semantic_text: The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests, and must fail the merged unit line coverage when it is below the floor stored in scripts/coverage-floor.json.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e1bfc0f036fe89fb4d92856e731322d9cdfc5cc08a760ec0111d0aa0fe77b20b
semantic_inventory:
  - claim_key: CLAIM-91CDBE7193F78F0D
    claim_text: The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests, and must fail the merged unit line coverage when it is below the floor stored in scripts/coverage-floor.json
    role: normative
    status: missing
    span:
      start: 0
      end: 266
    subjects:
      - kibi.ci.unit_coverage_gate
logic_claims:
  - CLAIM-91CDBE7193F78F0D
id: REQ-ci-unit-coverage-merge-job-fail
type: req
pair_reviews: []
---
The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests, and must fail the merged unit line coverage when it is below the floor stored in scripts/coverage-floor.json.

## Context

Coverage had to be 100% but only a 50% line floor and a Codecov patch target existed, and Codecov is not part of the required check. A repository floor that only moves up, plus a per-pull-request check on the lines it adds, stops coverage from sliding without depending on an external service.
