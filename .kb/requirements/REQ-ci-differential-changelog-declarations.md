---
title: The CI differential job must read declarations from the changelog sections newer than each package's published version
status: open
required_evidence: tested
origin:
  kind: agent
  ref: Narrows REQ-ci-differential-job-fail-pull-request, whose statement already names the changelog entries newer than the last release.
  recorded_at: '2026-12-19T00:15:36.038Z'
semantic_text: The CI differential job must read a scenario's declaration from the changelog sections of each package whose version is newer than that package's published version, and from no older section.
rationale: The version step consumes the changesets and moves their text into each package's CHANGELOG.md, so the release pull request finds a marker only there. A section the published release already has describes an older decision and must not excuse a new difference.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bf4f9efd1369f98d7f40bcb034a595e3c1b1d030dc40d80a41e30c249699078a
semantic_inventory:
  - claim_key: CLAIM-F9A16E4EC4113BFB
    claim_text: The CI differential job must read a scenario's declaration from the changelog sections of each package whose version is newer than that package's published version, and from no older section
    role: normative
    status: modeled
    span:
      start: 0
      end: 190
logic_claims:
  - CLAIM-F9A16E4EC4113BFB
id: REQ-ci-differential-changelog-declarations
type: req
---
The CI differential job must read a scenario's declaration from the changelog sections of each package whose version is newer than that package's published version, and from no older section.

## Context

The version step consumes the changesets and moves their text into each package's CHANGELOG.md, so the release pull request finds a marker only there. A section the published release already has describes an older decision and must not excuse a new difference.

## Source

> REQ-ci-differential-job-fail-pull-request, approved by the maintainer on 2026-12-18.
