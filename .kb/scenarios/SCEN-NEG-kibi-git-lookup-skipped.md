---
title: Kibi never calls an installed Git missing only because PATH lacks it
status: active
expects: rejection
tags:
  - negative-path
  - vcs
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T12:15:53.227Z'
id: SCEN-NEG-kibi-git-lookup-skipped
type: scenario
---
Given an installed Git whose folder is not on PATH, where Kibi would call Git missing without looking in the install locations, when a Kibi command runs in a repository, then Kibi rejects that answer: it uses the installed Git, and refuses with GIT_NOT_AVAILABLE only when none is found.