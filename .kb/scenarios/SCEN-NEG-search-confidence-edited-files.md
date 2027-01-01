---
title: A label that ignores an edited linked file is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2027-01-01T10:53:14.449Z'
id: SCEN-NEG-search-confidence-edited-files
type: scenario
---
Given a file with uncommitted changes that implements the leading requirement, when the label does not read its link, then that answer is wrong.