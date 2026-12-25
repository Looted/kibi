---
title: A provider that fails or never runs is not left out of the answer
status: active
expects: rejection
tags:
  - negative-path
  - plugins
origin:
  kind: agent
  recorded_at: '2026-12-25T12:39:46.259Z'
id: SCEN-NEG-capability-provider-not-consulted-dropped
type: scenario
---
A replace provider fails, so the augment provider configured after it never runs. Leaving either one out of the answer is refused: the CLI route names both, each with its reason, in its data and in its text.