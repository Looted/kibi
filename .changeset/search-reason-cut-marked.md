---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**A cut reason in `kb_search` says so, and a required first step comes before the data.** When a governing requirement's reason is longer than the 280 characters the answer keeps, `why` now carries `cut`, for example `reason cut: 2 more sentences; kb_query {"id":"REQ-x"} shows it whole`, and the same note replaces the text when the answer is trimmed to its byte budget. Before, the cut was silent and an agent could take the opening sentence for the whole reason. A result whose first next action is required (such as the firm-edit review's ask to record the person's reason) now lists `nextActions` before `data` in the JSON result, so the ask is not thousands of characters in; the review's text already opens with it, and a test now holds that.

Technical summary: `reasonCutNote` and `proseOf` in `packages/cli/src/search-answer.ts`; key order in `toKibiResult` (`packages/cli/src/public/operations/result-envelope.ts`).
