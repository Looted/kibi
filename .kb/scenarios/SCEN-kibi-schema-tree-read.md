---
title: A tree read runs every file its entries take, or is refused
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T08:02:43.319Z'
id: SCEN-kibi-schema-tree-read
type: scenario
---
Given migrations that the entries of a Git tree take, some not named .sql, when the tree is read, then those files are run, and where a submodule may hold a migration the read is refused.