---
title: A legacy kibi-plugin-* or kibi-lang-* name in the kibi config block is ignored
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:05.155Z'
id: SCEN-NEG-kibi-legacy-plugin-names-in-config-reads-legacy-names-in-config
type: scenario
---
Given package.json kibi.declinedPlugins lists kibi-plugin-search-hints, when Kibi reads the config, then the bundled search hints provider is still offered, which this requirement rejects.

This is the failure side of REQ-kibi-legacy-plugin-names-in-config.