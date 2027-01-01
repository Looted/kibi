---
title: Kibi records to the branch store without Git
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:30:15.374Z'
id: SCEN-kibi-git-missing-records-branch-store
type: scenario
---
Given a Git repository whose Git cannot be found and a readable branch and index, when Kibi syncs and records a rule, then both succeed in the store of that branch and no second store is created.