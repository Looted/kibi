---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**The `kb_record` line in the session instructions says what `restsOn` and `test` take.** `restsOn` is shown as `[footing the person stated, e.g. a scope limit]` and `test` as `TEST-id`, so an agent that never opens the full schema records what the decision depends on, as the person said it, and passes a TEST entity id instead of a file path. The glosses come from the operation schema, and the field descriptions say the same.
