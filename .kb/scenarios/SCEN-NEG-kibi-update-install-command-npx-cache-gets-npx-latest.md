---
title: A run from the npx cache is told to install globally
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:10.134Z'
id: SCEN-NEG-kibi-update-install-command-npx-cache-gets-npx-latest
type: scenario
---
Given kibi running from the npx cache, when the notice prints, then it names npm install -g, which this requirement rejects.

This is the failure side of REQ-kibi-update-install-command.