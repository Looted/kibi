---
"@getkibi/cli": patch
---

<!-- release: performance -->

**kb_search results are about 9% smaller: a result row, a governing requirement's title and each next action are said once.** Without `fields: "full"`, a decision card row keeps its `line` and leaves out the `entity` fields the line already spells out: `firmness` when the line carries `[firm]`, a `status` the line tags, and the `title` when the line reads back as exactly that title (a clipped line, or a title with ` — `, ` (` or a line break, keeps it). `id` and `type` stay. A governing requirement in the answer no longer carries a `title` when its `statement` begins with it (compared with whitespace runs collapsed); the title is that opening, and the result row of the same requirement still gives it. A title the statement does not open with, a title cut with an ellipsis, and a requirement without a statement keep the title. When the first result is a firm requirement, the `ask_person` next action's `reason` points to `requirementIds` (the firm requirement first, the other rules after it) instead of repeating the other rules' ids, which the action's `input` and `otherRules` already list. Every operation result lists each next action once. On 19 searches of an onboarded project the mean result went from 6,936 to 6,341 characters. `fields: "full"` is unchanged.

Technical summary: `compactSearchAnswer` drops the title through `statementOpensWithTitle` (`CompactSearchAnswerRequirement.title` is optional); `otherRulesOf` takes `questionByInput` for `kb_search` (`OTHER_RULES_QUESTION_BY_INPUT`); `distinctActions` removes equal next actions.
