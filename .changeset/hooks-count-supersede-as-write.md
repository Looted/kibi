---
"@getkibi/agent-core": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**A supersede counts as recording a rule.** The hooks on every host now treat an applied `kb_supersede` (a call with `approvedPlanHash`, or `kibi supersede` in a shell) as a knowledge-base write: a session that edits source and then supersedes a requirement is no longer told at Stop that it recorded nothing (on Codex that blocked the turn), and it gets the signoff reminder for the requirement it wrote. A plan-only call and a dry run still count for nothing.

Technical summary: `effectiveKbOperation` maps an applied `kb_supersede` to `kb_upsert`, `isRequirementUpsert` accepts its payload and the `kibi supersede` shell form, and the `supersede` CLI route is read as a `kb_upsert` like `record`.
