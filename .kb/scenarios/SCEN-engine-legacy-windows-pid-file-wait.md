---
title: An upgraded Windows client waits for the previous release's daemon
status: active
tags:
  - engine
  - upgrade
origin:
  kind: agent
  recorded_at: '2026-12-23T02:55:08.629Z'
expects: success
id: SCEN-engine-legacy-windows-pid-file-wait
type: scenario
---
Given a daemon of the previous release on Windows whose PID file has the old name and whose process is alive, when an upgraded client starts the engine, it waits for that daemon and reports that it is still draining instead of starting a second writer.