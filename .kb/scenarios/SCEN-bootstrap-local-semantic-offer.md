---
title: Bootstrap offers local semantics for five prose documents
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:24.163Z'
id: SCEN-bootstrap-local-semantic-offer
type: scenario
---
Given a repository with five Markdown documents besides README, changelog, license, contributing, code of conduct and security files, when kibi plan-bootstrap runs, then pluginOffers names @getkibi/plugin-local-semantic.
