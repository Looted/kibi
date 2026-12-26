---
title: A project set up before an upgrade hears about a plugin that fits it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T01:11:50.846Z'
id: SCEN-kibi-plugin-offer-upgraded-project
type: scenario
---
Given a set-up project with UI components whose package.json neither activates nor declines @getkibi/plugin-ui, when kibi status and kibi doctor run and a first session starts, then each names the plugin and both answers, and a second session of the same release does not repeat it.
