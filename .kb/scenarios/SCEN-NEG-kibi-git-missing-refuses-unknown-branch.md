---
title: Kibi never guesses the branch
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:30:36.402Z'
id: SCEN-NEG-kibi-git-missing-refuses-unknown-branch
type: scenario
---
Given a repository without Git and a detached HEAD, where Kibi would pick a branch anyway, when a rule is recorded, then Kibi rejects that choice with GIT_NOT_AVAILABLE and writes nothing.