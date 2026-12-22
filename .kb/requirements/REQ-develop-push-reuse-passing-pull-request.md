---
title: A develop push reuses the CI checks of a merged train or directly merged pull request with the same git tree
status: open
firmness: default
origin:
  approved_by: maintainer
  kind: agent
  recorded_at: '2026-12-21T13:48:23.000Z'
  ref: 'Maintainer decision, 2026-12-21, approving REQ-develop-push-reuse-passing-pull-request: "Approve all."'
rationale: A landed merge train or directly merged pull request already ran all CI jobs on the exact git tree develop now holds; re-running 29 CI jobs on push to develop starves the next merge train of runners without adding evidence.
semantic_text: A develop push must reuse the passing pull-request CI run of its merged train or directly merged pull request only when the pushed merge commit's git tree matches the run's attested tree and its required check passed on that merged head.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3fad1e0ee7e27ef80b664c807123b4a8093d56c2624a8c54f9114b2748041550
semantic_inventory:
  - claim_key: CLAIM-73FFB698F3AC1A42
    claim_text: A develop push must reuse the passing pull-request CI run of its merged train or directly merged pull request only when the pushed merge commit's git tree matches the run's attested tree and its required check passed on that merged head
    role: normative
    span:
      end: 236
      start: 0
    status: modeled
    subjects:
      - kibi.ci.merge_train
logic_claims:
  - CLAIM-73FFB698F3AC1A42
id: REQ-develop-push-reuse-passing-pull-request
type: req
required_evidence: tested
---
A develop push must reuse the passing pull-request CI run of its merged train or directly merged pull request only when the pushed merge commit's git tree matches the run's attested tree and its required check passed on that merged head.

## Context

A landed merge train or directly merged pull request already ran all CI jobs on the exact git tree develop now holds; re-running 29 CI jobs on push to develop starves the next merge train of runners without adding evidence.
