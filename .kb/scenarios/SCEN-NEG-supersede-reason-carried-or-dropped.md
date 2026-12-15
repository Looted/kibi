---
title: A replacement that neither carries nor drops the earlier reason is accepted
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:05.735Z'
id: SCEN-NEG-supersede-reason-carried-or-dropped
type: scenario
---
Given a superseding write whose reason omits the earlier requirement's reason and cites no words that drop it, when Kibi accepts it, then the earlier reason is lost; Kibi refuses that write with a retry that carries the earlier reason.
