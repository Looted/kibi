---
title: The cached install stays on an older version though the channel tag names a newer one
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:21.005Z'
id: SCEN-NEG-opencode-plugin-auto-update-updates-cached-install-from-channel-tag
type: scenario
---
Given auto-update on and a newer version on the entry's dist-tag, when the plugin starts, then the cached install is left as it is, which this requirement rejects.

This is the failure side of REQ-opencode-plugin-auto-update.