---
title: Kibi never carries on without Git silently
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:31:30.921Z'
id: SCEN-NEG-kibi-git-missing-warns-agent
type: scenario
---
Given a repository without Git, where Kibi would answer without saying Git is missing, when the agent records a rule, then Kibi rejects that silence and the result carries git_not_found.