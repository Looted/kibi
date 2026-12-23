---
title: A second writer must not start beside the previous release's daemon
status: active
tags:
  - negative-path
  - engine
  - upgrade
origin:
  kind: agent
  recorded_at: '2026-12-23T02:55:19.109Z'
expects: rejection
id: SCEN-NEG-engine-legacy-windows-pid-file-wait
type: scenario
---
Given a client that starts a daemon while the previous release's PID file names a live process, when the engine is started, the result is rejected: no daemon may be started.