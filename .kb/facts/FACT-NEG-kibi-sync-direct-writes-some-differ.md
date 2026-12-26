---
status: active
fact_kind: property_value
subject_key: kibi.sync.direct_writes
property_key: written_records_differing_from_authored_files_after_plain_sync
operator: gt
value_type: int
title: A written record still differs from its authored files after a plain sync
value_int: 0
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:13:42.141Z'
id: FACT-NEG-kibi-sync-direct-writes-some-differ
type: fact
---
The failure side: after a plain sync the store still holds what the write stored, though the authored files say otherwise.