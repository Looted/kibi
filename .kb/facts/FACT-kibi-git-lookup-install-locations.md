---
title: Kibi looks in the usual install locations before treating Git as missing
status: active
fact_kind: property_value
subject_key: kibi.git_lookup
property_key: install_locations_searched_before_missing
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-5F868DAFD9374B0F
claim_text: Before Kibi treats Git as missing, it must look for a Git executable in the usual install locations outside PATH, and use it when it answers `git --version`
text_ref: REQ-before-kibi-treats-git-missing-look
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T10:35:46.299Z'
id: FACT-kibi-git-lookup-install-locations
type: fact
---
