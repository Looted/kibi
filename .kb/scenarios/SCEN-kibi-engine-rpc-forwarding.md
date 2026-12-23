---
title: A typed read is forwarded
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T04:42:27.971Z'
id: SCEN-kibi-engine-rpc-forwarding
type: scenario
---
Given a running engine daemon, when a client calls get_entity, then the daemon answers it.