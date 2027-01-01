---
title: Runs sharing one diagnostic folder write to no common file
status: active
fact_kind: property_value
subject_key: kibi.diagnostic_usage_log
property_key: runs_per_run_file
operator: eq
value_type: int
value_int: 1
text_ref: REQ-diagnostic-mode-kibi-send-usage-rows
claim_key: CLAIM-BC72AA980A786036
claim_text: With diagnostic mode on, Kibi must send usage rows to one file per run inside the folder KIBI_DIAGNOSTIC_DIR names instead of .kb/usage.log, and must keep writing .kb/usage.log when KIBI_DIAGNOSTIC_DIR is unset
origin:
  kind: agent
  recorded_at: '2027-01-01T10:20:21.865Z'
id: FACT-PROP-diagnostic-log-runs-per-file
type: fact
---
Runs sharing one diagnostic folder write to no common file.
