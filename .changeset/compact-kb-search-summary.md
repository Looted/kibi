---
"kibi-cli": minor
"kibi-mcp": minor
---

`kb_search` summary responses are ~22–35% smaller on the wire while keeping all five ranked decision cards, statements, recorded reasons, and situational warnings intact. Agents spend less context on repeated JSON boilerplate and make no additional follow-up `kb_query` calls. Full uncompacted payloads remain available with `fields: "full"`.

Technical summary:
- `packages/cli/src/search-answer.ts`: `answerQuotedIds` now includes governing requirements with clipped statements so `slimAnsweredMatches` drops redundant `line` copies; `factAtDetail` omits `title` (when `claim` is present) and default `status: "active"` in summary mode; `answerNote` omits its static boilerplate tail in summary mode while preserving all situational warnings; `compactSearchAnswer` omits empty lists, default values, and `verdict: "none"` in summary mode.
- `packages/cli/src/public/operations/discovery-executors.ts` & `packages/cli/src/search-hints.ts`: omit default false booleans and empty lists from `queryAnalysis` in summary mode, and compact `queryAnalysis.hints` on strong fused searches to `{ id, score }` (omitting `provider` and item `title`, while keeping `diagnostics` and `shadow`).
- `packages/cli/src/public/operations/specs/discovery.ts`: move the static `answer.note` guidance once into `searchSpec.description` and update CLI/MCP contract fixtures.
- `packages/mcp/src/server/tools.ts`: `withAgentVisibleText` omits the redundant trailing `decisionSearchText` summary for `kb_search` when embedding `JSON.stringify(data)`.
- `scripts/retrieval-eval/cards.ts`: measure serialized summary payload characters instead of card lines alone.
