---
title: Symbol values get their own ids and ordinary values keep theirs
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T09:51:42.333Z'
id: SCEN-kibi-symbol-value-ids
type: scenario
---
Given claims that differ only in values such as a+b and a*b or ^^ and **, when their ids are built, then each gets its own id and a value of letters and digits gets the id it had before.
