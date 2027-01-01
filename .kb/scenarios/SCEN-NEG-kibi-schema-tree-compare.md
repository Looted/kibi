---
title: A change cannot pick the reader that judges it
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T01:33:56.160Z'
id: SCEN-NEG-kibi-schema-tree-compare
type: scenario
---
Given a change that lists another plugin than its base, when the plugins of the comparison are chosen, then the change's list is not taken.
