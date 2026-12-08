---
title: The update notice names one fixed command whatever the install
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:08.564Z'
id: SCEN-NEG-kibi-update-install-command-names-install-specific-command
type: scenario
---
Given a running copy installed by any means, when a newer @getkibi/cli is published, then the notice names the same command, which this requirement rejects.

This is the failure side of REQ-kibi-update-install-command.