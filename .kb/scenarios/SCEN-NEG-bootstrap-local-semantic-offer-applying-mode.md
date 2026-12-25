---
title: Bootstrap never offers local semantics in an applying mode
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T17:43:18.031Z'
id: SCEN-NEG-bootstrap-local-semantic-offer-applying-mode
type: scenario
---
Given a repository with five prose Markdown documents, when kibi plan-bootstrap runs, then the @getkibi/plugin-local-semantic offer activates no capability in replace or augment mode.
