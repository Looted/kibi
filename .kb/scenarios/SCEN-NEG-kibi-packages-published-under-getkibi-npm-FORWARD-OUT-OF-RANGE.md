---
title: A forwarding release outside the last unscoped release's caret range is refused
status: active
expects: rejection
tags:
  - negative-path
  - release
  - scope-move
origin:
  kind: agent
  recorded_at: '2026-12-08T18:28:31.773Z'
id: SCEN-NEG-kibi-packages-published-under-getkibi-npm-FORWARD-OUT-OF-RANGE
type: scenario
---
Given kibi-cli last released 2.46.0, when the forwarding release is built, then its version stays inside ^2.46.0 so npm update reaches it, instead of a 3.x release that existing ranges never resolve. scripts/tests/build-legacy-shims.test.ts "shim versions stay inside the caret range of the last unscoped release" exercises it.

This is the failure side of the scope-move requirement.