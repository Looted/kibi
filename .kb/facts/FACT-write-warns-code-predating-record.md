---
title: Writes warn about code older than a related firm record
status: active
fact_kind: property_value
subject_key: kibi.write_result.predating_code_warning
property_key: warns
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-61F9773185C6E043
claim_text: A kb_record or requirement kb_upsert result must warn when a related current firm requirement's implementing code got its current behaviour in a commit older than that record, naming the requirement, the commit and its subject, and saying that the no-conflict outcome compares records and not code
origin:
  kind: agent
  recorded_at: '2026-12-25T19:04:31.253Z'
id: FACT-write-warns-code-predating-record
type: fact
---
