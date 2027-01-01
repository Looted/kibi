---
title: A hash that leaves out a running entry is never produced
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
Given two entries that run a file and give its object different definitions, when the hash of the object is taken, then a hash that leaves one of those definitions out is never produced.
