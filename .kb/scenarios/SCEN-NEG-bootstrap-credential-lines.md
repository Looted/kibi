---
title: A credential written in a documentation line is withheld from the plan
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:03.720Z'
id: SCEN-NEG-bootstrap-credential-lines
type: scenario
---
Given a repository document whose heading or must line writes out a password or login, when kibi plan-bootstrap runs, then no fact is planned from that line and suppressedCandidates names its file and line with the reason credential_like.
