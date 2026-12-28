---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: performance, highlight -->

**Faster paginated coverage reports and configurable Prolog timeout.** `kibi report` drops from 59.6s to 29.5s cold and from 38.9s to 14.8s warm on Kibi's own ~14.8k-entity KB (1,139 requirements, 6,073 symbols, 25,054 relationships). Set `KIBI_PROLOG_TIMEOUT_MS` to raise the 120s per-query Prolog timeout for larger KBs on contended CI runners.

### Technical summary

- Added an indexed coverage memo (`coverage_memo_header/5`, `coverage_memo_row/3`, and `discovery:coverage_memo_page_json/12`) in `@getkibi/core` so pages 2..N of a coverage report read only the requested slice without re-sending `TestBindings` or deep-copying the full sorted row list from `coverage_memo/4`. Retained up to 4 recent entries so `by: symbol` does not evict `by: req`.
- Updated `readCoveragePages` in `@getkibi/cli` to use `discovery:coverage_memo_page_json/12` on long-lived engines with transparent fallback to `discovery:coverage_report_json`, and cached loaded core modules per long-lived engine port in `runOperationJsonQuery`.
- Raised `pure_memo_limit` in `requirement_proof.pl` from 4,096 to 32,768 to avoid mid-report memo thrashing on large KBs, and removed a duplicate `count_direct_symbols` traversal per requirement.
- Added `KIBI_PROLOG_TIMEOUT_MS` (default `120000`) via `getPrologTimeoutMs` across CLI, engine daemon, runtime, and MCP server, and scaled `ENGINE_READ_TIME_LIMIT_CAP_MS` accordingly.
