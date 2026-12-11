---
"@getkibi/runtime": minor
"@getkibi/cli": patch
"@getkibi/agent-core": patch
"@getkibi/mcp": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-antigravity": patch
"kibi-claude": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: behaviour -->

**Skills cover conditions, reading search results and replacing firm rules.** The `kibi-usage` and `kibi-decisions` skills and the session brief now cover the steps that went wrong most often in benchmark runs. A condition the person puts on a rule ("for now", "until ...", "since nobody ...") goes in `restsOn` on the same `kb_record`, in their words, and a task that touches the condition of a governing rule's `rests on` raises it before changing code. They say where the rule is in a search result (`data.answer.governing[]`: `id`, `statement`, `why.text`, `restsOn`, `firmness`), to read those fields whole over MCP and CLI JSON, and to search again with the task's own terms, or raise `limit` or pass `offset`, when the result is truncated and no returned rule covers them. Hook rows are the rules of the code in view: a rule governs a request only if its statement covers the behaviour asked for. `kibi-decisions` gives one working recipe with exact payloads for replacing a firm rule (one `kb_upsert` of the new requirement with `origin.ref`, the `supersedes` link and `## Why this changed`, then closing the old one; not `kb_record` first, which writes a firm requirement the next write cannot change) and the error a firm requirement's `kb_upsert` returns without `origin.ref`. At level `remember` the skills ask only for the steps a result's `nextActions` lists and `kb_model` only when listed. They close with `kb_check` with `changed: true`, fix every blocking finding on what the agent wrote (including ones its own write introduced) and re-run until `commitAllowed` is true; `kb_check` with `rules` is a probe, not the closing check. A rule that shows `restsOn` is raised before changing code unless the person's message is the one changing that rule. The session brief, and so the managed section of `AGENTS.md`, gains three short lines for the first three points.
