---
title: A tree that cannot be read whole is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T01:33:45.415Z'
id: SCEN-NEG-kibi-schema-tree-read
type: scenario
---
Given a submodule that a kibi.schemas entry can run files in, when the Git tree is read, then the read is refused and returns no objects.
