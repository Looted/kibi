---
"@getkibi/runtime": patch
"@getkibi/cli": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-antigravity": patch
"kibi-claude": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Skills point at the ready-made firm-edit reviews.** The `kibi-usage` and `kibi-decisions` skills now say that the reviews to fill for a `firm_edit_unreviewed` finding are in `evidence.reviewInput` of the `kb_check` or `kibi check --staged --format json` result, so agents no longer pull them out of the suggestion text, and that the result of `kb_review_firm_edit` already includes the changed check on the reviewed files, so no separate check is needed right after it.

Technical summary: `kibi-usage` is 3.3.4 and `kibi-decisions` 1.17.4; the mirrors are regenerated with `bun run sync:agent-skills`.
