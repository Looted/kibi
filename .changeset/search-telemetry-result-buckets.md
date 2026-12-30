---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: new -->

**Separate candidate-pool and returned-card buckets in search telemetry.** Anonymous `kb_search` telemetry now emits bucketed `returned_count_bucket` and `high_confidence_count_bucket` alongside the existing candidate-pool `result_count` bucket, without sending exact counts or KB content. <!-- test: packages/cli/tests/usage-telemetry-outcomes-e2e.test.ts::a refused payload is sent as rejected with its code, and never its content -->

### Technical summary

- Added optional `returnedCount` and `highConfidenceCount` to `OperationSignals` in `@getkibi/agent-core` and bucketed them through `RESULT_COUNT_BUCKETS` into `returned_count_bucket` and `high_confidence_count_bucket` in `signalProperties()`.
- Populated `returnedCount` (from `data.returned` or `data.results.length`) and `highConfidenceCount` (from `data.answer.governing.length`, or `0` when results were returned without a governing answer layer) in `operationTelemetrySignals()` for `kb_search` across both CLI and MCP (`@getkibi/runtime`).
