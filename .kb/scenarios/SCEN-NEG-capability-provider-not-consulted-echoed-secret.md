---
title: A provider that quotes its secret in its failure does not get it into the answer
status: active
expects: rejection
tags:
  - negative-path
  - plugins
origin:
  kind: agent
  recorded_at: '2026-12-25T12:39:49.701Z'
id: SCEN-NEG-capability-provider-not-consulted-echoed-secret
type: scenario
---
A provider fails with an error that quotes the value of its declared secret, in the code and the message, also across the point where the message is cut. The attempt is contained: no part of the answer shows the value, whole or cut short.