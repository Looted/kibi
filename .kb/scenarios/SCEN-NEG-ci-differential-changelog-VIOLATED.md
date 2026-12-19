---
title: A marker in a changelog section the last release already has excuses a new difference
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-19T00:14:49.068Z'
id: SCEN-NEG-ci-differential-changelog-VIOLATED
type: scenario
---
A marker in a changelog section at or below the published version is read as a declaration and excuses a difference it never described. This is the failure side the changelog reading must not produce; the marker unit tests cover this case.
