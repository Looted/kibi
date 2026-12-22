---
"@getkibi/core": minor
"@getkibi/cli": minor
"@getkibi/runtime": patch
---

<!-- release: new -->

**Multi-dimensional Prolog test obligation solver.** Kibi's Prolog engine now derives deterministic `OBL-<12HEX>` test obligations across numeric/set boundaries, `kibi.logic.v1` MC/DC clause flips and `unless` exception overrides, satisfiability-pruned 2-wise cross-fact pairs, and string/regex/state-order negatives via the typed `derive_obligations` JSON-RPC method while honoring the `<= 12` inline preview limit.

### Technical summary

- Added `packages/core/src/test_obligations.pl` exporting `requirement_test_obligations/3`, `obligation_coverage_summary/2`, `obligation_id/5`, `mcdc_rule_obligations/3`, `pairwise_fact_obligations/3`, and `string_and_order_obligations/2`. <!-- test: packages/core/tests/test_obligations.plt::numeric_boundaries_and_cardinality -->
- Added `kibi.logic.v1` MC/DC clause-flip and `unless` exception-override witness derivation. <!-- test: packages/core/tests/test_obligations.plt::logic_ir_mcdc_and_unless_exceptions -->
- Added 2-wise cross-fact interaction derivation with exact numeric infeasibility pruning via `intervals:numeric_constraints_satisfiable/2`. <!-- test: packages/core/tests/test_obligations.plt::pairwise_interactions_and_infeasibility_pruning -->
- Added string boundary/delimiter negatives and `precedes`/`transitions` order and forbidden-transition negatives. <!-- test: packages/core/tests/test_obligations.plt::string_regex_and_state_order_negatives -->
- Registered `derive_obligations` in `packages/core/src/rpc_server.pl` and `EngineRpcMethodMap` in `packages/cli/src/prolog/rpc-protocol.ts` with `<= 12` default inline preview and deterministic `offset`/`limit` pagination. <!-- test: packages/core/tests/test_obligations.plt::preview_limit_and_rpc_pagination -->
