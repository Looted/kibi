---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**Faster supersession checks, check rules and engine replies.** On a 400-requirement supersession chain, `superseded-requirement-open` cycle analysis takes 21 ms instead of 6 s; the authored-KB check rules alone take 1.29 s instead of 2.44 s on Kibi's own KB (a stage time: a whole `kibi check` still takes about 29 s); and an 8 MiB engine reply arriving in 16 KiB chunks is reassembled in 22 ms instead of 290 ms.

- `supersession_cycles/2` finds strongly connected components with Tarjan's algorithm instead of a reachability search per requirement. <!-- test: packages/core/tests/checks.plt::supersession_tarjan_large_chain_with_cycles -->
- Engine socket readers keep a frame's chunks and join them once, when the declared length has arrived (8 MiB in 64 KiB chunks: 102 ms before, 24 ms now). <!-- test: packages/cli/tests/engine-mutation.test.ts::joins a frame's chunks once, however many there are -->
- The `PrologProcess` and engine daemon query caches are bounded by entry count and byte size, and read-only calls keep cached answers.
- The runtime directory accepted for engine sockets is remembered while the configured path is still that private directory (500 lookups: 13 ms before, 1.6 ms now). <!-- test: packages/cli/tests/engine-mutation.test.ts::notices a configured runtime path that was swapped for a symbolic link -->
- `kb_check` collectors share one snapshot of the authored KB, `kibi sync` hashes each input once per run, and intent search reads a Markdown body only when the file changed since its tokens were cached; every Markdown entity of the requested type stays in the ranking. <!-- test: packages/cli/tests/prolog/cache-framing-and-snapshot.test.ts::weighs query words over every entity of the type, not only the bodies that contain them -->
