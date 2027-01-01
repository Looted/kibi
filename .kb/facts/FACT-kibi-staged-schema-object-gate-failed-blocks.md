---
title: The commit check blocks on migrations that do not run
status: active
fact_kind: property_value
subject_key: kibi.schema_object.gate
property_key: failed_migrations_block
operator: eq
value_type: bool
value_bool: true
polarity: require
origin:
  kind: agent
  recorded_at: '2027-01-01T20:48:00.160Z'
claim_key: CLAIM-2BABC8953C27928B
claim_text: kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run
id: FACT-kibi-staged-schema-object-gate-failed-blocks
type: fact
---
