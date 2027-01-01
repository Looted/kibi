---
title: Kibi never takes files on disk for tracked files
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:30:54.370Z'
id: SCEN-NEG-kibi-git-missing-refuses-unknown-index
type: scenario
---
Given a repository without Git and a split index, where Kibi would compile whatever is on disk, when it syncs, then Kibi rejects that input with GIT_NOT_AVAILABLE.