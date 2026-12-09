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

**An unknown skill or skill resource is a typed rejection.** `kb_skills_load` and `kb_skills_read` with a skill id or resource that does not exist now fail with `SKILL_NOT_FOUND` or `SKILL_RESOURCE_NOT_FOUND` (or `VALIDATION_FAILED` for a path outside the skill), keep the message and the list of declared resources, and are recorded by anonymous telemetry as `rejected` instead of `error`. Other skill failures keep the original error as their cause.
