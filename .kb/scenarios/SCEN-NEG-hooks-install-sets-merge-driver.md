---
title: A value REQ-hooks-install-sets-merge-driver forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:40.972Z'
id: SCEN-NEG-hooks-install-sets-merge-driver
type: scenario
---
Given a driver already set (in the repository or the global config), manifests not routed to merge=kibi, or no Git work tree, when kibi hooks install runs, then it changes no value and says nothing of the driver, and it never writes the global config. merge-driver-setup.test.ts and hooks-install-mutation.test.ts exercise it.