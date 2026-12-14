---
title: A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync
status: active
fact_kind: property_value
subject_key: kibi.kb.branch
property_key: pending_receipt_uncommitted_missing_file_is_quarantined
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-AC269E7CD3E69556
claim_text: A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync
text_ref: REQ-kibi-pending-receipt-committed-elsewhere
tags:
  - lane:strict
  - fact:property_value
  - branching
  - sync
origin:
  kind: agent
  recorded_at: '2026-11-15T17:30:00.000Z'
id: FACT-kibi-pending-receipt-uncommitted-missing-fails
type: fact
---
A receipt whose absent file no local branch has committed must be quarantined as PENDING_SOURCE_MISSING instead of failing the sync. Grounds a clause of REQ-kibi-pending-receipt-committed-elsewhere.