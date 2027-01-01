---
title: A hash that leaves an entry out does not stand for the object
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T03:28:41.264Z'
id: SCEN-NEG-kibi-schema-tree-compare-entry-left-out
type: scenario
---
Given two entries that run a file and a hash over one of their definitions, when the hash of the object is taken, then that hash is not it.
