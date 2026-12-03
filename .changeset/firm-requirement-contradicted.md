---
"kibi-core": minor
"kibi-agent-core": minor
"kibi-cli": minor
"kibi-mcp": patch
"kibi-claude": minor
"kibi-codex": minor
"kibi-cursor": minor
"kibi-zcode": minor
"kibi-opencode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
---

A firm requirement that the code already contradicts can now be recorded as in doubt, so it is no longer cited as support for a change:

- `kb_review_firm_edit` takes a `contradicted` verdict (with `statementVersion` and a note on what the code does) when the code before the edit already says something other than a current firm requirement. It is stored under `.kb/code-contradictions/`, apart from the firm-edit receipts.
- While it is open, `kb_search` leads the requirement's card with the doubt, hooks in every harness label the requirement as contradicted, the firm-edit note shows the recorded note beside the statement, and `keeps` is refused for it.
- `kibi check --staged` reports `firm_requirement_contradicted` and `kb_check` reports the new `firm-requirement-contradicted` rule, both blocking, until the person decides: supersede or restate the requirement with their words, or record a `holds` verdict with their words in `requestQuote`.
- The firm-edit note, the commit gate's `firm_edit_unreviewed` suggestion and the `kibi-decisions` skill now separate the two cases: `changes` when the edit makes the statement false, `contradicted` when the code already did.
