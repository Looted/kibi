---
title: Kibi refuses, or writes another store, when Git is missing and the branch is readable
status: active
fact_kind: property_value
subject_key: kibi.git_missing_store
property_key: records_to_repository_branch_store
operator: eq
value_type: bool
value_bool: false
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:30:10.606Z'
id: FACT-NEG-kibi-git-missing-records-branch-store
type: fact
---
Kibi refuses, or writes another store, when Git is missing and the branch is readable. The failure-side scenario assumes this state and expects Kibi to reject it.