---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**`kb_search` shows a governing requirement's statement whole up to 1,200 characters, a longer one cut with a marker.** The statement of each governing requirement in the answer was clipped at 300 characters with only an ellipsis, which could hide the clause that mattered. It is now shown whole up to 1,200 characters. A longer one is cut to 1,200 characters and `statementCut`, directly after `statement`, names the call that shows it whole, for example `statement cut: kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a statement the body derives). A cut statement sets `answer.truncated`; when the answer must shrink to its 16 KB budget a statement is still removed after the reasons and the evidence, and its marker with it.

Technical summary: `SEARCH_ANSWER_LIMITS.statementChars` (300 to 1,200), `requirementStatementCut` (replaces `requirementStatementClipped`), `SearchAnswerRequirement.statementCut` and `trimGoverningStep` in `packages/cli/src/search-answer.ts`. REQ-search-answer-statement-length is recorded and the 300-character clause leaves REQ-search-answer-governing-statement.
