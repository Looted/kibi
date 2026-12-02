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

Fewer wasted round trips when an agent works on code a firm requirement governs:

- Firm-edit notes in every harness now end with the exact `kb_review_firm_edit` input for the touched symbols (requirement, file, symbol), leaving the verdict and the note for the agent.
- `kb_review_firm_edit` now returns the commit gate's verdict on the reviewed files with the new receipts (`check`, or `checkError` when the gate cannot run), and every harness's hooks count that call as the impact check of those files, so no separate `kb_check` is asked for.
- `kb_upsert` and `kb_validate_upsert` now report every schema error of an entity or relationship in one rejection instead of one per call, leaving out errors that only repeat another.
