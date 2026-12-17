---
title: No search drops a quarantined requirement, leaves its source unnamed or advises a sync that cannot lift the quarantine
status: active
fact_kind: property_value
subject_key: kibi.search.quarantined_source
property_key: quarantined_source_search_failures
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:22.183Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kb-search-keep-requirement-whose-source
claim_key: CLAIM-59119280B3D47B82
claim_text: kb_search must keep a requirement whose source file is quarantined in its results, name the source and the remedy for that file, and never advise kibi sync for a quarantine it cannot lift
id: FACT-search-quarantined-source-visible
type: fact
---
