---
title: Code from a later root commit is not reported as older than the rule
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T23:37:03.088Z'
id: SCEN-NEG-later-root-commit-not-older
type: scenario
---
Given code imported by one root commit after a requirement was stated, when kb_search shows the requirement, then no result reports the code as older than it.