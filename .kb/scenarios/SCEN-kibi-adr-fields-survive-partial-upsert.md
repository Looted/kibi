---
title: Sync and upsert keep an ADR claim, exemption, floor and links
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T08:24:43.036Z'
id: SCEN-kibi-adr-fields-survive-partial-upsert
type: scenario
---
Given an ADR with a claim ledger, an exemption reason, required_evidence and traceability links, one authored as Markdown and one written with kibi upsert, when each is synced, updated with an upsert that names only its title and synced again, then the compiled entity and its relationships still hold every one of them.