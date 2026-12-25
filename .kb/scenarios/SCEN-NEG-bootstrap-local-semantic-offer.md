---
title: Bootstrap offers no local semantics for four prose documents
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:26.071Z'
id: SCEN-NEG-bootstrap-local-semantic-offer
type: scenario
---
Given a repository with four Markdown documents besides README, changelog, license, contributing, code of conduct and security files, plus those files, when kibi plan-bootstrap runs, then pluginOffers does not name @getkibi/plugin-local-semantic.
