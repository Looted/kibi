---
title: The merge train refuses a pull request over the size limit unless it is overridden
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - proof
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T15:28:35.062Z'
semantic_text: When size limits are set, the merge train boards no pull request, other than a release pull request or a receipt refresh, that changes more lines or files than they allow, not counting generated and mechanical paths, unless it carries the size-override label.
rationale: The pull request with 390 changed files that brought a bug into a release had no reviewer who could read it, and the limit forces a split before it can board. Generated bundles, lockfiles, receipts and the knowledge base do not count because a reader does not read them. A pull request that cannot be split carries an explicit label, so the exception is visible on the pull request.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8c767a0cf158486c532fa8f2ad18e0e287f40287ec6c7040f05ec77449380f04
semantic_inventory:
  - claim_key: CLAIM-CBB12576683EDA16
    claim_text: When size limits are set, the merge train boards no pull request, other than a release pull request or a receipt refresh, that changes more lines or files than they allow, not counting generated and mechanical paths, unless it carries the size-override label
    role: condition
    status: modeled
    span:
      start: 0
      end: 258
logic_claims:
  - CLAIM-CBB12576683EDA16
id: REQ-ci-merge-train-size-limit
type: req
---
When size limits are set, the merge train boards no pull request, other than a release pull request or a receipt refresh, that changes more lines or files than they allow, not counting generated and mechanical paths, unless it carries the size-override label.

## Context

The pull request with 390 changed files that brought a bug into a release had no reviewer who could read it, and the limit forces a split before it can board. Generated bundles, lockfiles, receipts and the knowledge base do not count because a reader does not read them. A pull request that cannot be split carries an explicit label, so the exception is visible on the pull request.
