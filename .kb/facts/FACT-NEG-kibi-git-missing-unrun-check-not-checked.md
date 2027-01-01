---
title: Kibi reports a check it could not run as passed
status: active
fact_kind: property_value
subject_key: kibi.git_missing_checks
property_key: unrun_git_check_reported_not_checked
operator: eq
value_type: bool
value_bool: false
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:31:05.618Z'
id: FACT-NEG-kibi-git-missing-unrun-check-not-checked
type: fact
---
Kibi reports a check it could not run as passed. The failure-side scenario assumes this state and expects Kibi to reject it.