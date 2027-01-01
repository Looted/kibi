---
title: With diagnostic mode on, Kibi must send usage rows to one file per run inside the folder…
status: open
firmness: firm
origin:
  kind: human
  ref: Ok, do the PR. I think we should just extended the diagnostic mode variables.
  recorded_at: '2027-01-01T10:17:50.292Z'
rationale: Cloud containers are reclaimed after a run, so logs kept only in the checkout are lost; parallel runs sharing one folder must not write to the same file.
semantic_text: With diagnostic mode on, Kibi must send usage rows to one file per run inside the folder KIBI_DIAGNOSTIC_DIR names instead of .kb/usage.log, and must keep writing .kb/usage.log when KIBI_DIAGNOSTIC_DIR is unset.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b832b584c36b935888136a5f8fdd273d8e1b0188c81dea03e0076a2d395bc52b
semantic_inventory:
  - claim_key: CLAIM-BC72AA980A786036
    claim_text: With diagnostic mode on, Kibi must send usage rows to one file per run inside the folder KIBI_DIAGNOSTIC_DIR names instead of .kb/usage.log, and must keep writing .kb/usage.log when KIBI_DIAGNOSTIC_DIR is unset
    role: normative
    status: modeled
    span:
      start: 0
      end: 210
    subjects:
      - kibi.diagnostic_usage_log
logic_claims:
  - CLAIM-BC72AA980A786036
id: REQ-diagnostic-mode-kibi-send-usage-rows
type: req
---
With diagnostic mode on, Kibi must send usage rows to one file per run inside the folder KIBI_DIAGNOSTIC_DIR names instead of .kb/usage.log, and must keep writing .kb/usage.log when KIBI_DIAGNOSTIC_DIR is unset.

## Context

Cloud containers are reclaimed after a run, so logs kept only in the checkout are lost; parallel runs sharing one folder must not write to the same file.

## Source

> Ok, do the PR. I think we should just extended the diagnostic mode variables.
