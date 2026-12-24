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
Given a repository document that holds rules naming no credential and headings and rules naming one, when kibi plan-bootstrap runs, then the rules that name no credential are planned, each must, shall or should line and heading that names a credential is handed to the agent as a follow-up that names its file and line with the reason credential_like, and no planned write, signal, diagnostic or prompt repeats the text of a withheld line.