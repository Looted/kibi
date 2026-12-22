---
title: Onboarding harvester rejects foreign keys and kb_plan_bootstrap strips networked external providers
status: active
expects: rejection
tags:
  - negative-path
  - plugins
  - bootstrap
  - onboarding
origin:
  kind: agent
  recorded_at: '2026-12-22T11:01:54.653Z'
id: SCEN-NEG-bootstrap-offline-enrichment-safety
type: scenario
---
Verifies the negative safety boundaries for onboarding harvesting and offline bootstrap enrichment: closed-set validators reject foreign or duplicate keys, host composition falls back to the builtin baseline on invalid output, and filterResolutionForOperation strips network: true providers during kb_plan_bootstrap.