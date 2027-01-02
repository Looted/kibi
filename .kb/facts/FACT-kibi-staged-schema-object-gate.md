---
title: The commit check judges a changed or removed linked schema object as edited code
status: active
fact_kind: property_value
subject_key: kibi.schema_object.gate
property_key: changed_object_is_edited_code
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-F6FBDBC270A7E70B
claim_text: kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements
origin:
  kind: agent
  recorded_at: '2027-01-01T20:47:54.483Z'
id: FACT-kibi-staged-schema-object-gate
type: fact
---
