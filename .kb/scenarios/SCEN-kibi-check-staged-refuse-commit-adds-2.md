---
title: A commit adding a key-shaped fact title is refused
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:11:38.637Z'
id: SCEN-kibi-check-staged-refuse-commit-adds-2
type: scenario
---
Given a staged new fact titled with a key and a value, when kibi check --staged runs, then it refuses and names the fact and its title, and leaves facts already committed alone.
