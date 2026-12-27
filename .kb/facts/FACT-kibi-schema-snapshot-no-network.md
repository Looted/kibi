---
title: A schema read opens no network connection
status: active
fact_kind: property_value
subject_key: kibi.schema_object.snapshot
property_key: network_connections_opened
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:22.893Z'
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-EC89FFF2C0F99822
claim_text: The SQL schema reader must run the migrations in a throwaway in-memory database that opens no network connection
id: FACT-kibi-schema-snapshot-no-network
type: fact
---
