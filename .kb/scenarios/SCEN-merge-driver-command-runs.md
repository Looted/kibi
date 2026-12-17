---
title: kibi hooks install sets only a merge driver command that runs, and kibi doctor reports one that does not
status: active
expects: success
tags:
  - hooks
  - doctor
  - merge-driver
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:50.509Z'
id: SCEN-merge-driver-command-runs
type: scenario
---
Given a repository where the Kibi command does not resolve from its root, or a configured merge.kibi.driver whose command does not run, when the person runs kibi hooks install or kibi doctor, the driver is set only to a command that runs and doctor reports the one that does not.