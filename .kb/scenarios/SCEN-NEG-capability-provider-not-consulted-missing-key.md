---
title: A provider without its key is named without any secret value
status: active
expects: rejection
tags:
  - negative-path
  - plugins
origin:
  kind: agent
  recorded_at: '2026-12-25T09:23:24.263Z'
id: SCEN-NEG-capability-provider-not-consulted-missing-key
type: scenario
---
An activated provider needs a secret that is not set. The call falls back to the built-in answer, the result names the provider and the unset secret by name, and no secret value appears.
