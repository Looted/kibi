---
title: A root commit made after a rule was stated does not make code older than it
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:52.187Z'
id: SCEN-later-root-commit-not-older
type: scenario
---
Given code imported by one root commit after a requirement was stated, when the requirement is found with kb_search, then no note says its code is older than it.