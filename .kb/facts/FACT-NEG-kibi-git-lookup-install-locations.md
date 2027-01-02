---
title: Kibi calls Git missing without looking in the install locations
status: active
fact_kind: property_value
subject_key: kibi.git_lookup
property_key: install_locations_searched_before_missing
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T12:15:50.462Z'
id: FACT-NEG-kibi-git-lookup-install-locations
type: fact
---
Kibi treats Git as missing as soon as `git` is not on PATH, although it is installed in a usual location. The failure-side scenario assumes this state and expects Kibi to reject it.