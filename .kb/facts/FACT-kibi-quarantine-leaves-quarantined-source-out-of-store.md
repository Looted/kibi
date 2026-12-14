---
title: leaves quarantined source out of store
status: active
fact_kind: property_value
subject_key: kibi.sync.quarantine
property_key: leaves_quarantined_source_out_of_store
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.sync.quarantine.leaves_quarantined_source_out_of_store.eq.true
claim_key: CLAIM-20A3C029C7BF685D
claim_text: 'A source that fails extraction, proposition-complete ingestion, or a pending-source check (file edited outside Kibi, or missing) must be quarantined: its entities and relationships are left out of the compiled store (a source that compiled before keeps its last compiled entities, marked quarantined), and no other source is refused because of it'
text_ref: packages/cli/src/commands/sync.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:10:44.300Z'
id: FACT-kibi-quarantine-leaves-quarantined-source-out-of-store
type: fact
---
