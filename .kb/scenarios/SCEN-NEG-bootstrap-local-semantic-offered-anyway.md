---
title: A plan that offers local semantics is wrong
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T22:39:57.271Z'
id: SCEN-NEG-bootstrap-local-semantic-offered-anyway
type: scenario
---
Given a repository full of prose documents, when kibi plan-bootstrap runs, then a plan whose pluginOffers names @getkibi/plugin-local-semantic is wrong.