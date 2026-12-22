---
title: A clean checkout type-checks and removed build output is emitted again
status: active
expects: success
origin:
  kind: agent
  ref: 'Maintainer-agreed fix on pull request 1190: clean installs type-check and removed output is rebuilt.'
  recorded_at: '2026-12-22T20:12:34.599Z'
tags:
  - typescript
id: SCEN-tsc-clean-checkout-and-rebuild
type: scenario
---
Given a fresh install and the project-reference graph, when tsc -b runs, then every type package a config or source names resolves, and after a project's dist/ is removed the next tsc -b emits it again because its build info lives with its output and is left out of the published tarball.