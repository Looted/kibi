---
title: A runtime tarball with the pinned sha512 is unpacked
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:50.813Z'
id: SCEN-search-rerank-runtime-pin
type: scenario
---
Given tarballs whose sha512 matches, when the runtime is installed, then this platform's files are unpacked and renamed into the cache.