---
title: Reading what Git tracks from the index when Git cannot be found
status: active
fact_kind: subject
subject_key: kibi.git_missing_index_reading
tags:
  - vcs
  - cli
  - mcp
  - branching
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:29:51.107Z'
id: FACT-SUBJ-kibi-git-missing-index-reading
type: fact
---
How Kibi learns the list of tracked files by parsing the repository index file itself, and which index formats it cannot read. It does not cover which branch is checked out.