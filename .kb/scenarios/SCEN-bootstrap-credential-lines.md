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
Given a repository document that holds rules naming no credential and headings and rules naming one, when kibi plan-bootstrap runs, then the rules that name no credential are planned, each must, shall or should line and heading that names a credential is listed as suppressed with its file and line, and no planned write, signal or diagnostic repeats the text of a withheld line.