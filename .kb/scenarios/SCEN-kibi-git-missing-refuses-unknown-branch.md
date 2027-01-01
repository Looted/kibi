---
title: Kibi refuses when the branch cannot be known
status: active
expects: success
tags:
  - vcs
  - cli
origin:
  kind: agent
  ref: 'Approved on 2027-01-01: "Yes"'
  recorded_at: '2027-01-01T13:30:33.793Z'
id: SCEN-kibi-git-missing-refuses-unknown-branch
type: scenario
---
Given a repository without Git in a state where the branch cannot be read for certain, such as a detached HEAD, reftable, a bare repository, GIT_DIR set, a malformed Git file or a rebase, when Kibi reads or writes, then it fails with GIT_NOT_AVAILABLE naming the reason and creates no store.