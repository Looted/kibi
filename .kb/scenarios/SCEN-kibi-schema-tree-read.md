---
title: A tree read runs every file its entries take, or is refused
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T01:20:06.044Z'
id: SCEN-kibi-schema-tree-read
type: scenario
---
Given migrations that the entries of a Git tree take, some not named .sql, when the tree is read, then the objects are those the disk read of the same files gives, and where a submodule may hold a migration the read is refused.
