---
title: Bootstrap plans facts from documentation and leaves out credential lines
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:01.894Z'
id: SCEN-bootstrap-credential-lines
type: scenario
---
Given a repository document that holds lines writing out no credential and lines writing out a credential, when kibi plan-bootstrap runs, then the lines without a credential are planned and no planned write, signal or diagnostic repeats a credential.
