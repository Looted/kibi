---
title: Kibi never stops or splits the store only because Git is missing
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:30:18.051Z'
id: SCEN-NEG-kibi-git-missing-records-branch-store
type: scenario
---
Given a Git repository whose Git cannot be found, where Kibi would refuse or write to another store although the branch is readable, when a rule is recorded, then Kibi rejects that answer and records to the store of the checked-out branch.