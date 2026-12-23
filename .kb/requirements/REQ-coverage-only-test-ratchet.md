---
title: A new coverage-only test file is refused at commit and in pull request CI
status: open
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:16:20.272Z'
rationale: Tests are meant to assert observable behavior, not lines, and coverage-only test files accumulate beside the tests of the code they cover.
semantic_text: The pre-commit hook and pull request CI must refuse a change that adds or renames a file to a coverage-only test name outside a coverage-isolates directory.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bcd95f9831b168f37fe7c4fcb651ee2a81ecc1b29ecca26a9ea7e05b55fb9a0f
semantic_inventory:
  - claim_key: CLAIM-FFCD31FF0B15BBD6
    claim_text: The pre-commit hook and pull request CI must refuse a change that adds or renames a file to a coverage-only test name outside a coverage-isolates directory
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.repository.coverage_only_tests
logic_claims:
  - CLAIM-FFCD31FF0B15BBD6
id: REQ-coverage-only-test-ratchet
type: req
approved_by: maintainer
---
The pre-commit hook and pull request CI must refuse a change that adds or renames a file to a coverage-only test name outside a coverage-isolates directory.

## Context

Tests are meant to assert observable behavior, not lines, and coverage-only test files accumulate beside the tests of the code they cover.
