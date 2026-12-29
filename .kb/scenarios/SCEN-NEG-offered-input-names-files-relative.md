---
title: An offered call that names a workspace file by its absolute path is not produced
status: active
priority: must
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T20:29:40.147Z'
id: SCEN-NEG-offered-input-names-files-relative
type: scenario
---
Given a caller who names a file of the workspace by its absolute path,

When Kibi offers a call back,

Then no input it offers carries that absolute path: each names the file relative to the workspace.
