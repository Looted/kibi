---
status: active
fact_kind: property_value
subject_key: kibi.cli.symbol.planned_link
operator: eq
value_type: bool
polarity: require
title: A planned entry is pending only while its declaration is unwritten
property_key: planned_entry_pending_only_while_unwritten
value_bool: true
claim_key: CLAIM-7FD1FA202B587524
claim_text: kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name
origin:
  kind: agent
  recorded_at: '2026-12-29T21:12:06.815Z'
id: FACT-kibi-planned-symbol-link-pending
type: fact
---
