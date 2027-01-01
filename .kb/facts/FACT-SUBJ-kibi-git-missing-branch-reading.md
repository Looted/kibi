---
title: Reading the branch from repository files when Git cannot be found
status: active
fact_kind: subject
subject_key: kibi.git_missing_branch_reading
tags:
  - vcs
  - cli
  - mcp
  - branching
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:29:47.519Z'
id: FACT-SUBJ-kibi-git-missing-branch-reading
type: fact
---
How Kibi learns the checked-out branch from HEAD, the .git entry and the repository config without running Git, and which states leave that branch unknown. It does not cover which files are tracked.