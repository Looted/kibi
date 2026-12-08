---
title: An exact semver pin is updated in place
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:15.164Z'
id: SCEN-NEG-opencode-plugin-auto-update-exact-pin-gets-notice-only
type: scenario
---
Given an entry pinned to an exact version, when a newer version exists, then the plugin updates the cached install, which this requirement rejects.

This is the failure side of REQ-opencode-plugin-auto-update.