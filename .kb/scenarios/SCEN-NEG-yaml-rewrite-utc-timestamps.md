---
title: A value REQ-yaml-kibi-rewrites-keep-every-timestamp forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:32:37.673Z'
id: SCEN-NEG-yaml-rewrite-utc-timestamps
type: scenario
---
Given a manifest timestamp written with an offset or with no zone, when kibi sync --refresh-symbol-coordinates rewrites the manifest, then no timestamp without a Z designator is produced.