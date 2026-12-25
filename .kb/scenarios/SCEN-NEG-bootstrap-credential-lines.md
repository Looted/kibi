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
Given a repository document whose heading or must line writes out a password or login, when kibi plan-bootstrap runs, then no fact is planned from that line, its text appears nowhere in the output, and suppressedCandidates and a follow-up diagnostic name its file and line with the reason credential_like.