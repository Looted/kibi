---
title: A second session of one release does not repeat the offer
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T01:31:27.691Z'
id: SCEN-NEG-kibi-plugin-offer-repeated
type: scenario
---
Given a first session already heard the offer, when a second session or MCP initialize of the same Kibi release starts, then a repeated offer is rejected.
