---
title: 'REQ-opencode-registers-bundled-skills: happy path'
status: active
expects: success
priority: must
tags:
  - opencode
  - skills
origin:
  kind: agent
  recorded_at: '2026-12-14T08:11:21.078Z'
id: SCEN-opencode-registers-bundled-skills
type: scenario
---
Given an OpenCode configuration whose skills setting is absent, a list of paths and URLs, or an object with paths and urls, when the plugin's config hook runs, then the setting names the plugin's shipped skills folder once and still holds every path and URL the user listed. packages/opencode/tests/kibi-skills.test.ts and plugin.mutation.test.ts exercise it.