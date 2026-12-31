---
status: active
fact_kind: property_value
subject_key: kibi.cli.symbol.planned_link
operator: eq
value_type: bool
polarity: require
title: A pending symbol is activated only by extractor resolution
property_key: pending_symbol_activated_only_by_resolution
value_bool: true
claim_key: CLAIM-769B55369A3FD5FC
claim_text: kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending
origin:
  kind: agent
  recorded_at: '2026-12-29T21:12:11.047Z'
id: FACT-kibi-planned-symbol-link-promotion
type: fact
---
