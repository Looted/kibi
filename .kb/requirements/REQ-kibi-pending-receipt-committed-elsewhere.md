---
title: A pending receipt whose file another local branch committed is retired
status: open
priority: must
required_evidence: tested
semantic_text: kibi sync must retire a pending-source receipt whose file is absent from the checkout but committed on another local branch, instead of failing. A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync.
semantic_clauses:
  - kibi sync must retire a pending-source receipt whose file is absent from the checkout but committed on another local branch, instead of failing.
  - A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f156d765198d3819b8698d33149292f9fd81c8e8251bc133dd6aa4f536467d6d
semantic_inventory:
  - claim_key: CLAIM-5A641BD70C6A5BE4
    claim_text: kibi sync must retire a pending-source receipt whose file is absent from the checkout but committed on another local branch, instead of failing
    role: normative
    status: modeled
    span:
      start: 0
      end: 143
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-AC269E7CD3E69556
    claim_text: A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync
    role: normative
    status: modeled
    span:
      start: 145
      end: 276
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-5A641BD70C6A5BE4
  - CLAIM-AC269E7CD3E69556
tags:
  - git
  - branching
  - sync
origin:
  kind: agent
  recorded_at: '2026-11-15T17:30:00.000Z'
  approved_by: maintainer
  ref: 'Maintainer, in review on 2026-11-15: approved this requirement statement as written. Maintainer decision, 2026-12-14, approving the per-source quarantine design as proposed: the second sentence now says the receipt is quarantined as PENDING_SOURCE_MISSING instead of failing the sync.'
id: REQ-kibi-pending-receipt-committed-elsewhere
type: req
---
kibi sync must retire a pending-source receipt whose file is absent from the checkout but committed on another local branch, instead of failing. A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync.

## Context

After pending-source receipts recorded their branch, a receipt was retired once the current branch tracked its file. A file written on main and committed on a feature branch with no sync there kept its receipt, and back on main, where the file is absent, sync failed with "Pending source is missing". Sync now checks whether a local branch has committed the missing file and retires the receipt if so; a file no local branch holds is quarantined as PENDING_SOURCE_MISSING, so the rest of the KB still compiles, and kibi check blocks until the file is restored or the branch is recovered.

## Source

> Maintainer, in review on 2026-11-15: approved this requirement statement as written.
> Maintainer decision, 2026-12-14, approving the per-source quarantine design as proposed: the second sentence now says the receipt is quarantined as PENDING_SOURCE_MISSING instead of failing the sync.
