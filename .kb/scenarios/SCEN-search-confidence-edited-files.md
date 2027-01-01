---
title: An edited linked file raises the label of a search that names none
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T10:53:05.001Z'
id: SCEN-search-confidence-edited-files
type: scenario
---
Given a leading card whose requirement is implemented in a file with uncommitted changes, when a search names no file, then a low confidence label becomes weak.