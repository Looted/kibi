---
title: A runtime tarball with another sha512 is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:52.733Z'
id: SCEN-NEG-search-rerank-runtime-pin
type: scenario
---
Given a tarball whose sha512 differs, when the runtime is installed, then nothing is unpacked or installed.