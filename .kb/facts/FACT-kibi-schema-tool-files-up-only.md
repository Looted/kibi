---
title: No tool file runs otherwise than its tool would
status: active
fact_kind: property_value
subject_key: kibi.schema_object.migration_tool_files
property_key: files_run_otherwise_than_their_tool
origin:
  kind: agent
  recorded_at: '2026-12-26T13:50:53.666Z'
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-EF1DB6AF2A5B5066
claim_text: The SQL schema reader must run only the Up sections of a goose, dbmate or sql-migrate file and refuse a file that its tool would reject or read another way
id: FACT-kibi-schema-tool-files-up-only
type: fact
---
