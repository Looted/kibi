---
title: Kibi names the checks it could not run
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:31:09.769Z'
id: SCEN-kibi-git-missing-unrun-check-not-checked
type: scenario
---
Given a repository without Git, when kibi status or kibi check runs, then the result lists each Git-dependent check as not checked.