---
title: A develop push reuses the proof of the directly merged pull request with the same tree and snapshot
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - proof
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving the proposed fast path that merges a lone up-to-date pull request directly and reuses its proof on the develop push: "Yes, please."'
  approved_by: maintainer
  recorded_at: '2026-12-08T23:59:00.000Z'
rationale: A pull request merged directly was proven on the tree the develop commit now has, so proving the push again costs a full proof run without adding evidence. The reuse rests on the pull request's own attestation of its tree and canonical snapshot, so a push whose tree or files differ still runs the full proof.
semantic_text: A develop push that merges a directly merged pull request reuses that pull request's proof only when the attested tree and canonical snapshot equal the pushed commit's.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3f964f04c9afd042b126e0607f0f3707addf0d872936a3ffc5ef6d3f712c5ff8
semantic_inventory:
  - claim_key: CLAIM-D1C96765F99F18F7
    claim_text: A develop push that merges a directly merged pull request reuses that pull request's proof only when the attested tree and canonical snapshot equal the pushed commit's
    role: normative
    status: modeled
    span:
      start: 0
      end: 167
logic_claims:
  - CLAIM-D1C96765F99F18F7
id: REQ-ci-proof-reuse-direct-merge
type: req
---
A develop push that merges a directly merged pull request reuses that pull request's proof only when the attested tree and canonical snapshot equal the pushed commit's.

## Context

The pull request run attests its git tree and canonical snapshot; the develop push reads that attestation for the second parent of its merge commit and reuses the pull request's report. A head that a merge train proved keeps the train rule of REQ-ci-proof-reuse-train-merge.

## Source

> Maintainer decision, 2026-12-08, approving the proposed fast path that merges a lone up-to-date pull request directly and reuses its proof on the develop push: "Yes, please."