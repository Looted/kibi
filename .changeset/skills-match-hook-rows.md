---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The skills describe what the hooks show now.** The `kibi-usage` hook-snippets guide gave "at most 3 rows" in the form `<title> — <symbol>`; it now lists the real limits (3 per event, 5 for a whole file, 10 per session) and every row form and marker the hooks print (`; why:`, `via`, `used by`, `[firm, in doubt: …]`, `[firm, contradicted]`), and says when a requirement is shown again. `kibi-decisions` no longer calls `kb_supersede` "a CLI route": it is an MCP tool and a CLI route.

Technical summary: canonical skill text under `packages/runtime/src/skills`, mirrors regenerated with `sync-agent-skills.ts`.
