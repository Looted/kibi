---
title: A corpus case whose commit the installed hook cannot run is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:20:46.524Z'
id: SCEN-NEG-upgrade-corpus-run-every-case-through
type: scenario
---
Given a corpus case restored next to an install in which the hook cannot find the installed Kibi, or whose install prints a peer-dependency, deprecated or engine warning, when the case runs, then the case fails instead of passing on another kibi.
