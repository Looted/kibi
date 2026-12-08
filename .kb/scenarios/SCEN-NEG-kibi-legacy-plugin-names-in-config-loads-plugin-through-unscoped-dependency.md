---
title: A plugin listed only under its unscoped dependency name fails to load
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:03.602Z'
id: SCEN-NEG-kibi-legacy-plugin-names-in-config-loads-plugin-through-unscoped-dependency
type: scenario
---
Given a project that depends only on kibi-plugin-jev, when Kibi loads plugins, then the plugin is reported missing, which this requirement rejects.

This is the failure side of REQ-kibi-legacy-plugin-names-in-config.