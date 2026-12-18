---
"@getkibi/runtime": patch
"@getkibi/cli": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: internal -->

**The `kibi-usage` skill tells agents to check their own work.** A new `workflows.md` section, "Checking your own work", tells agents to run what Kibi prints, test both sides of a rule's condition, let a new route inherit its siblings' rules, and vary fixtures away from the project's habits; the Check step points to it.

Technical summary: canonical skill text under `packages/runtime/src/skills`, mirrors regenerated with `sync-agent-skills.ts`.
