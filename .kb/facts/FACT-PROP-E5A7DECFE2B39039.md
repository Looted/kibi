---
title: At session stop, kibi-claude hooks must remind the agent at most once about each edited source file that lacks a later impact check
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.90
  - confidence-band:high
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:property_value
fact_kind: property_value
subject_key: kibi.claude.kibi_plugin
property_key: stop_reminders_per_unchecked_file
canonical_key: mcp-kibi-model-requirement:kibi.claude.kibi_plugin:stop_reminders_per_unchecked_file:lte:1
operator: lte
value_type: int
value_int: 1
claim_key: CLAIM-6BD137F24FF5D674
claim_text: At session stop, kibi-claude hooks must remind the agent at most once about each edited source file that lacks a later impact check
id: FACT-PROP-E5A7DECFE2B39039
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
