---
"@getkibi/cli": patch
---

<!-- release: improvement -->

**kb_search says a governing requirement's title once and lists each id once in its ask-the-person step.** Without `fields: "full"`, a governing requirement in the answer no longer carries a `title` when its `statement` begins with it (compared with whitespace runs collapsed); the title is that opening, and the result row of the same requirement still gives it. A title the statement does not open with, a title cut with an ellipsis, and a requirement without a statement keep the title. When the first result is a firm requirement, the `ask_person` next action's `reason` points to `requirementIds` (the firm requirement first, the other rules after it) instead of repeating the other rules' ids, which the action's `input` and `otherRules` already list. Next actions are listed once each. `fields: "full"` is unchanged.

Technical summary: `compactSearchAnswer` drops the title through `statementOpensWithTitle` (`CompactSearchAnswerRequirement.title` is optional); `otherRulesOf` takes `questionByInput` for `kb_search` (`OTHER_RULES_QUESTION_BY_INPUT`); `distinctActions` removes equal next actions.
