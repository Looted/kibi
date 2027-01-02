---
title: Kibi compiles whatever is on disk when it cannot read the index
status: active
fact_kind: property_value
subject_key: kibi.git_missing_index_reading
property_key: refuses_when_tracked_files_unknown
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:30:47.633Z'
id: FACT-NEG-kibi-git-missing-refuses-unknown-index
type: fact
---
Kibi compiles whatever is on disk when it cannot read the index. The failure-side scenario assumes this state and expects Kibi to reject it.