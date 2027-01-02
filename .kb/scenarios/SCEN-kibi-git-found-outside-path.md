---
title: Kibi uses a Git that is installed but not on PATH
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T10:46:20.220Z'
id: SCEN-kibi-git-found-outside-path
type: scenario
---
Given a Git repository and an installed Git whose folder is not on PATH, when a Kibi command runs, then Kibi finds that Git in an install location and the command answers for the repository's branch instead of refusing with GIT_NOT_AVAILABLE.