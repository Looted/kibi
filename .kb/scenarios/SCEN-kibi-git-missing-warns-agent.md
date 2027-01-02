---
title: Kibi tells the agent how to restore Git
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:31:28.337Z'
id: SCEN-kibi-git-missing-warns-agent
type: scenario
---
Given a repository without Git, when the first Kibi result reaches the agent, then it carries git_not_found with how to fix PATH or ask the person once whether to install Git.