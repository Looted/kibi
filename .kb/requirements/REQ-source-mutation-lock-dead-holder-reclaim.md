---
title: Source mutations automatically reclaim dead-PID locks when clean and engine janitor cleans stale or corrupt source locks
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: Source-mutating Kibi operations must automatically reclaim a dead holder source-authoring lock when no unfinished recovery journal exists, and kibi engine janitor must clean stale or corrupt source locks on apply while keeping live locks and locks with unfinished recovery journals intact.
rationale: Cancelled agent tool calls left dead-PID source-authoring.lock directories behind, blocking all subsequent Kibi writes until a human manually deleted the lock file.
origin:
  kind: human
  ref: 'Maintainer request on 2026-12-21: "Done. Is this a Kibi issue though? I shouldn''t be a bottleneck for recovery." -> "Ok, please plan a fix." -> "I would extended existing."'
  recorded_at: '2026-12-21T09:19:07.324Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 925cf004ea36ad4351c993fac778324f5311b52cfcf88f5885e79763da2de714
semantic_inventory:
  - claim_key: CLAIM-06FC267A917C33A1
    claim_text: Source-mutating Kibi operations must automatically reclaim a dead holder source-authoring lock when no unfinished recovery journal exists
    role: normative
    status: modeled
    span:
      start: 0
      end: 137
    subjects:
      - kibi.source_mutation_lock_recovery
  - claim_key: CLAIM-198210F8D2B2EDA2
    claim_text: kibi engine janitor must clean stale or corrupt source locks on apply while keeping live locks and locks with unfinished recovery journals intact
    role: normative
    status: modeled
    span:
      start: 143
      end: 288
    subjects:
      - kibi.source_mutation_lock_recovery
logic_claims:
  - CLAIM-06FC267A917C33A1
  - CLAIM-198210F8D2B2EDA2
id: REQ-source-mutation-lock-dead-holder-reclaim
type: req
---
Source-mutating Kibi operations must automatically reclaim a dead holder source-authoring lock when no unfinished recovery journal exists, and kibi engine janitor must clean stale or corrupt source locks on apply while keeping live locks and locks with unfinished recovery journals intact.

## Context

Cancelled agent tool calls left dead-PID source-authoring.lock directories behind, blocking all subsequent Kibi writes until a human manually deleted the lock file.

## Source

> Maintainer request on 2026-12-21: "Done. Is this a Kibi issue though? I shouldn't be a bottleneck for recovery." -> "Ok, please plan a fix." -> "I would extended existing."
