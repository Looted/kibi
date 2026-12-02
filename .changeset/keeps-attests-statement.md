---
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

A `keeps` firm-edit receipt now attests the requirement's whole current statement, not just the edit:

- Firm-edit notes in every harness quote the full current statement of each firm requirement they name (up to four), with a short statement version, and say that `keeps` means the code after the edit does everything the statement says. When any part is already false of the code, whether this edit or an earlier change made it so, the verdict is `changes`: name the part to the person and propose superseding the requirement.
- `kb_review_firm_edit` refuses a `keeps` review unless it carries `statementVersion`, the version of the requirement's current statement. The refusal quotes each such statement with its version, so one retry is enough on any host or from the CLI. A `changes` review needs no version.
- The commit gate's `firm_edit_unreviewed` and `firm_edit_breaks_rule` findings show the statement's version and ask for it in the review input.
