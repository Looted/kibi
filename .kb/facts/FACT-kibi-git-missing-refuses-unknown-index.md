---
title: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read what Git tracks from the repository index.
status: active
fact_kind: property_value
subject_key: kibi.git_missing_index_reading
property_key: refuses_when_tracked_files_unknown
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-D876811C85588C54
claim_text: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read what Git tracks from the repository index
text_ref: REQ-kibi-git-missing-refuses-unknown-tracked-files
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:30:40.501Z'
id: FACT-kibi-git-missing-refuses-unknown-index
type: fact
---
