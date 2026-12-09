---
title: The merge train merges a lone up-to-date pull request directly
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
rationale: A pull request whose head already contains the base tip was checked on exactly the tree its merge commit would hold, so a train would only repeat its CI and proof before landing it. Pull requests behind the base, several at once, or boarded with train checks configured still need a train, which proves the combination once.
semantic_text: The merge train merges a lone admitted pull request directly, without a train, only when its head contains the base tip, its required checks passed on that head, and no train checks are configured.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d74a6a4d6055b5c8b57d2bea7059bfba9f7e7293dd7561423b6d881e251910e4
semantic_inventory:
  - claim_key: CLAIM-C8DE3D8A9E7A6E9C
    claim_text: The merge train merges a lone admitted pull request directly, without a train, only when its head contains the base tip, its required checks passed on that head, and no train checks are configured
    role: normative
    status: modeled
    span:
      start: 0
      end: 196
logic_claims:
  - CLAIM-C8DE3D8A9E7A6E9C
id: REQ-ci-merge-train-direct-merge
type: req
---
The merge train merges a lone admitted pull request directly, without a train, only when its head contains the base tip, its required checks passed on that head, and no train checks are configured.

## Context

The action merges through the merge API with the merge method, pinned to the head whose required checks passed, and asks for the base tip again just before the merge; otherwise it assembles a train as before. The input direct-merge (MERGE_TRAIN_DIRECT) turns the fast path off.

## Source

> Maintainer decision, 2026-12-08, approving the proposed fast path that merges a lone up-to-date pull request directly and reuses its proof on the develop push: "Yes, please."