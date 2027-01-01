---
title: A link names a schema object only when the migrations leave it, and an unknown name is refused
status: active
fact_kind: property_value
subject_key: kibi.schema_object.link
property_key: name_must_exist
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-EA6C1D105DB5CA8A
claim_text: kb_record and implementedBy must accept the name of an object of a configured SQL schema when the migrations leave that object in the schema. kb_record and implementedBy must refuse an unknown object name and list the nearest names
origin:
  kind: agent
  recorded_at: '2026-12-31T13:24:00.329Z'
id: FACT-kibi-schema-object-link-targets
type: fact
---
