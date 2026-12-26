---
status: active
fact_kind: property_value
subject_key: kibi.sync.direct_writes
property_key: written_records_differing_from_authored_files_after_plain_sync
operator: eq
value_type: int
title: No written record outside a quarantined source differs from its authored files after a plain sync
value_int: 0
claim_key: CLAIM-444F7279C74605BB
claim_text: A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled, except where Kibi has quarantined the source
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:13:38.148Z'
id: FACT-kibi-sync-direct-writes-none-differ
type: fact
---
A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled, except where Kibi has quarantined the source.