---
title: A Bun global install is told to use npm
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:06.918Z'
id: SCEN-NEG-kibi-update-install-command-bun-global-gets-bun-add
type: scenario
---
Given kibi installed with bun add -g, when the notice prints, then it names npm install -g, which this requirement rejects.

This is the failure side of REQ-kibi-update-install-command.