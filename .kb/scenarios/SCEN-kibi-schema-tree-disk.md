---
title: A tree read gives the objects a disk read gives
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T08:03:38.433Z'
id: SCEN-kibi-schema-tree-disk
type: scenario
---
Given the same migrations in a Git tree and on disk, when both are read through the SQL plugin, then the tree read gives the objects the disk read gives.