---
title: the operation catalog
status: active
expects: success
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T17:12:06.424Z'
id: SCEN-every-operation-spec-effect-class
type: scenario
---
Given the operation catalog, when a host's hook reads a tool call, it takes the call's write class from the registry generated from each spec's kbEffect, so kb_record, an applied kb_supersede and kb_apply_plan count as requirement writes.
