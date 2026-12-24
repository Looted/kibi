---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**Faster supersession checks, check rules and large engine replies.** Finding the cycles in a 400-requirement supersession chain takes about 12 ms instead of 4.7 s (three runs of the check's Prolog predicate), the check rules read the authored KB once instead of once per rule, and a large engine reply is joined once instead of being copied for every chunk.

- `supersession_cycles/2` finds strongly connected components with Tarjan's algorithm instead of a reachability search per requirement. <!-- test: packages/core/tests/checks.plt::supersession_tarjan_large_chain_with_cycles -->
- Engine socket readers keep a frame's chunks and join them once, when the declared length has arrived. <!-- test: packages/cli/tests/engine-mutation.test.ts::joins a frame's chunks once, however many there are -->
- The `PrologProcess` and engine daemon query caches are bounded by entry count and byte size, and read-only calls keep cached answers.
- The runtime directory accepted for engine sockets is remembered while the configured path is still that private directory. <!-- test: packages/cli/tests/engine-mutation.test.ts::notices a configured runtime path that was swapped for a symbolic link -->
- the `kb_check` relationship-shard collectors share one snapshot of the authored KB, `kibi sync` hashes each input once per run, and intent search ranks a Markdown file from its cached tokens until the file is edited and reads its body only to cut the snippet of a returned match; every Markdown entity of the requested type stays in the ranking. <!-- test: packages/cli/tests/prolog/cache-framing-and-snapshot.test.ts::weighs query words over every entity of the type, not only the bodies that contain them -->
