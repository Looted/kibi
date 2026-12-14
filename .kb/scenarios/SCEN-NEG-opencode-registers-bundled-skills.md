---
title: A value REQ-opencode-registers-bundled-skills forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:11:22.431Z'
id: SCEN-NEG-opencode-registers-bundled-skills
type: scenario
---
Given a skills setting of a shape the plugin does not know, or no shipped skills folder to add, when the config hook runs, then it leaves the setting as it was and reports that it registered nothing, and it never replaces the user's list with its own. The same suites exercise it.