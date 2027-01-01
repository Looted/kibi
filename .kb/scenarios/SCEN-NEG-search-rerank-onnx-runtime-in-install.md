---
title: An install that carries the ONNX runtime is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:07:39.249Z'
id: SCEN-NEG-search-rerank-onnx-runtime-in-install
type: scenario
---
Given a Kibi package or the lockfile that names the ONNX runtime as a dependency, or a plugin that does not fetch it on first use, when the runtime tests run, then they fail.