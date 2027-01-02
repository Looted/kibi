---
title: Kibi refuses when the tracked files cannot be known
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:30:51.827Z'
id: SCEN-kibi-git-missing-refuses-unknown-index
type: scenario
---
Given a repository without Git and a split index, when Kibi reads or writes, then it fails with GIT_NOT_AVAILABLE naming the index and creates no store.