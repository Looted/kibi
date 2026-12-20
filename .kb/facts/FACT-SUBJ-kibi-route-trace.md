---
title: Route trace of the public entrypoints
status: active
fact_kind: subject
subject_key: kibi.route.trace
canonical_key: kibi.route.trace
tags:
  - strict-modeling
  - lane:strict
  - fact:subject
origin:
  kind: agent
  recorded_at: '2026-12-19T03:11:45.577Z'
id: FACT-SUBJ-kibi-route-trace
type: fact
---
The record that the CLI binary, an MCP tool call or a host hook was entered during a run, written to the directory named by KIBI_ROUTE_TRACE: one JSON line (route kind cli, mcp or hook; a name; the process id) per entry, in a file per process. It is for tests and the changeset claims check; it is not telemetry and nothing is sent anywhere.