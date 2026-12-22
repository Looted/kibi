---
"@getkibi/core": patch
"@getkibi/cli": patch
---

<!-- release: internal -->

**Typed SWI-Prolog JSON-RPC framing and bounded KB memoization.** Added `J` JSON-RPC command frames (`rpc_server.pl`, `PrologProcess.rpc`) with an allow-listed method dispatch, paginated summary entity projection, bounded `kb_entity_props_memo` eviction, and `urn:kibi:audit/*` compaction.

- Added `packages/core/src/rpc_server.pl` and `J <conn> <id> <bytes>\n<json>` command framing in `packages/core/src/query_server.pl`, dispatching only registered typed RPC methods and refusing unregistered methods or Prolog-goal injection payloads with structured `KibiErrorCode` responses. <!-- test: packages/cli/tests/prolog/rpc-transport.test.ts::round-trips typed RPCs, paginates summary entities, compacts audits, and refuses goal injection -->
- Added mapped `EngineRpcMethodMap`, `KibiErrorCode`, `encodeJsonRpcFrame`, `decodeJsonRpcSegment`, `classifyKibiErrorCode`, and `PrologProcess.rpc<M>(method, params)` across `packages/cli/src/prolog/`.
- Added `kb_entity_summary/3` (omitting `proof_receipts` and `semantic_inventory` blobs on summary reads), bounded `kb_entity_props_memo/2` (`kb_entity_props_memo_limit(4096)`), and `kb_compact_audit_triples/2` invoked during `kb_storage_compact/0`.
