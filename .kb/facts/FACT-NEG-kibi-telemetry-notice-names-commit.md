---
title: The first-run telemetry notice leaves out the build commit
status: active
fact_kind: property_value
subject_key: kibi.telemetry_notice
property_key: names_build_commit
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  recorded_at: '2027-01-01T13:56:23.035Z'
id: FACT-NEG-kibi-telemetry-notice-names-commit
type: fact
---
The notice lists what is collected without the commit Kibi was built from. The failure-side scenario assumes this state and expects it to be rejected.