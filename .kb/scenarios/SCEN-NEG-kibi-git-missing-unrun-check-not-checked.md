---
title: Kibi never reports an unrun Git check as passed
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:31:12.373Z'
id: SCEN-NEG-kibi-git-missing-unrun-check-not-checked
type: scenario
---
Given a repository without Git, where a Git-dependent check would come back clean without running, when kibi check runs, then Kibi rejects that answer and lists the check as not checked.