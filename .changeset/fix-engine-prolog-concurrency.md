---
"@getkibi/cli": patch
"@getkibi/core": patch
---

<!-- release: fix -->

**Concurrent engine reads and session bootstrap no longer race on Prolog indexes or thread lifecycle.** Fixes concurrency, protocol framing, and read-allowlist issues in the Prolog query server and engine daemon read pool. Concurrent reads synchronize property-fact index population, thread lifecycle, and session bootstrap cleanly, while malformed or bypass query shapes are safely serialized.

- **Prolog concurrency (`packages/core`)**: Protected `kb_property_fact_index/7` population with `kibi_property_fact_index` mutex and completion-sentinel double-check; replaced `kb_index_build` with recursive `with_kb_mutex` in `kb_ensure_indexes`; replaced fixed thread aliases in `query_server.pl` with mutex-guarded `ThreadId` tracking, `existence_error` respawn, and `thread_local` `owned_memory_file/1` cleanup.
- **Engine & framing (`packages/cli`)**: Fixed split header/length byte accounting and overflowed 0-segment emission in `FrameReader`; guarded 0-segment frames and bounded live stderr tail in `PrologProcess`; moved interactive cache lookup inside `ReadWriteQueue`; tightened `engine-read-goals.ts` against colon/quote/zero-arity/`predsort` bypasses; serialized `EngineSession.boot()` via `withExclusiveBootstrap` and routed `status`/`kbStatus`/`command.status` through `runRead`.
