---
title: Kibi npm package releases are versioned through Changesets on develop
status: open
semantic_text: All Kibi npm packages must share consistent semantic versioning. All release steps must be automated via Changesets. Version bumps and changelog updates must happen on develop, only in the release pull request, using bun run version-packages.
semantic_clauses:
  - All Kibi npm packages must share consistent semantic versioning
  - All release steps must be automated via Changesets
  - Version bumps and changelog updates must happen on develop, only in the release pull request, using bun run version-packages
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e36719ac951e35b41fa62eefb5bb49a4c35e68dd2c6b4ce44dabacf5aa413927
semantic_inventory:
  - claim_key: CLAIM-D3C7AC23296BED7E
    claim_text: All Kibi npm packages must share consistent semantic versioning
    role: normative
    status: modeled
    span:
      start: 0
      end: 63
  - claim_key: CLAIM-C174E132C461E804
    claim_text: All release steps must be automated via Changesets
    role: normative
    status: modeled
    span:
      start: 65
      end: 115
  - claim_key: CLAIM-C8B61D055D2A7B43
    claim_text: Version bumps and changelog updates must happen on develop, only in the release pull request, using bun run version-packages
    role: normative
    status: modeled
    span:
      start: 117
      end: 241
logic_claims:
  - CLAIM-D3C7AC23296BED7E
  - CLAIM-C174E132C461E804
  - CLAIM-C8B61D055D2A7B43
origin:
  kind: agent
  ref: 'Maintainer request, 2026-12-08: "Please update our agents.md with the updated guidelines (kibi also if we have anything release related, if not, just agents.md)."'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:20:45.088Z'
firmness: default
required_evidence: tested
tags:
  - release
  - automation
  - changesets
id: REQ-kibi-release-versioning-on-develop
type: req
approval_ref: 'Maintainer request, 2026-12-08: "Please update our agents.md with the updated guidelines (kibi also if we have anything release related, if not, just agents.md)."'
---
All Kibi npm packages must share consistent semantic versioning. All release steps must be automated via Changesets. Version bumps and changelog updates must happen on develop, only in the release pull request, using bun run version-packages.

## Context

Every version bump and changelog entry is reviewed on develop, in the release pull request, before a release reaches master. Feature and fix pull requests add changesets and never version packages.

## Why this changed

Split from REQ-020, which held two behaviors: versioning through Changesets on develop, and master CI that only publishes. Each child is one of them. Restated 2026-12-08 so version bumps happen only in the release pull request, not in feature branches.

## Source

> Maintainer request, 2026-12-08: "Please update our agents.md with the updated guidelines (kibi also if we have anything release related, if not, just agents.md)."

Earlier: Maintainer decision, 2026-11-05, approving the behavior splits of broad requirements in the KB gold-standard review (split batch 4): "ok"
