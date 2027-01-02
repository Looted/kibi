---
title: Kibi guesses a branch it cannot read for certain
status: active
fact_kind: property_value
subject_key: kibi.git_missing_branch_reading
property_key: refuses_when_branch_unknown
operator: eq
value_type: bool
value_bool: false
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:30:29.409Z'
id: FACT-NEG-kibi-git-missing-refuses-unknown-branch
type: fact
---
Kibi guesses a branch it cannot read for certain. The failure-side scenario assumes this state and expects Kibi to reject it.