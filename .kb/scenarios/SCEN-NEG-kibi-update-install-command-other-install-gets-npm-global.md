---
title: Any other install gets no install command
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:11.679Z'
id: SCEN-NEG-kibi-update-install-command-other-install-gets-npm-global
type: scenario
---
Given an install that matches none of the other cases, when the notice prints, then it names no command, which this requirement rejects.

This is the failure side of REQ-kibi-update-install-command.