---
title: A value REQ-doctor-host-plugins-check-compare-installed forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:12:12.659Z'
id: SCEN-NEG-doctor-host-plugin-versions
type: scenario
---
Given no plugin install or an unreadable plugin manifest, when kibi doctor runs, the check reports no install instead of a version mismatch.
