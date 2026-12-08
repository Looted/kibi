---
title: An OpenCode project on kibi-opencode is told to move and stays current
status: active
priority: should
tags:
  - opencode
  - auto-update
  - npm-scope
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:39.060Z'
id: SCEN-opencode-plugin-auto-update
type: scenario
---
Given opencode.json lists kibi-opencode with no pin and npm's latest dist-tag names a newer release, when OpenCode starts the plugin, then the plugin finds its entry under the legacy name, refreshes OpenCode's cached install to the newer version and says once that the entry should name @getkibi/opencode. An entry pinned to an exact version only gets a notice that a newer one exists, and a file:// entry gets no move notice. packages/opencode/tests/auto-update.test.ts and its mutation and coverage suites exercise it.