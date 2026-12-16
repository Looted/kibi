---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
"@getkibi/agent-core": patch
---

<!-- release: behaviour -->

**A reason in `kb_search` is shown whole up to 1,200 characters, and a longer cut says so; a required first step comes before the data.** A governing requirement's reason of up to 1,200 characters (was 280) reaches the answer whole. A longer one keeps its opening sentences and its closing one, and `why.cut` says how many sentences were left out and the call that shows it whole, for example `reason cut: 2 more sentences; kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a reason that lives in the body); the same note replaces the text when the answer is trimmed to its byte budget. Earlier reasons and not-governing entries carry the same marker when cut, so nothing is cut silently. A result whose first next action is required (such as the firm-edit review's ask to record the person's reason) now lists `nextActions` before `data` in the JSON result; the review's text already opens with the ask, and a test now holds that.

Technical summary: `SEARCH_ANSWER_LIMITS.reasonChars`, `reasonCutNote` and `proseOf` in `packages/cli/src/search-answer.ts`; `EarlierReason.cut` and `reasonCutCall` in `packages/agent-core/src/reason-text.ts`; key order in `toKibiResult` (`packages/cli/src/public/operations/result-envelope.ts`). REQ-search-answer-reason-length is restated and awaits the owner's approval.
