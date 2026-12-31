---
title: The commit check judges a changed or removed linked schema object and blocks on migrations that do not run
status: active
fact_kind: property_value
subject_key: kibi.schema_object.gate
property_key: changed_object_is_edited_code
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-60CFCF216BC83F00
claim_text: kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements. kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run
origin:
  kind: agent
  recorded_at: '2026-12-31T18:19:16.489Z'
id: FACT-kibi-staged-schema-object-gate
type: fact
---
