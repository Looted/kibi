---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**A replaced requirement's reason is carried or dropped on the person's words.** `kb_upsert` and `kb_record` now refuse a requirement that supersedes another which records a reason unless the new reason holds the earlier one or `dropsReason` quotes the person's words (also cited in `origin.ref`) that end it; the refusal quotes the earlier reason whole and its retry is the call that carries it. `kb_record` takes `supersedes` and `dropsReason`. `kb_search` and `kb_query` show the earlier reasons beside a requirement that supersedes others, and say "reason not recorded" for one without. A hook that shows a firm requirement with no recorded reason asks the agent to record the person's reason, if they gave one.

Technical summary: `supersede-reason.ts` (cli) holds the check; `reason-text.ts` (agent-core) holds the carry test, the `earlierReasonsText` rendering and the ask line used by `readContext`, `reasonLine` and `firmEditNotice`; `EntitySummary.earlierReasons`, `SearchAnswerRequirement.earlierReasons` and `notGoverning[].reason` are new fields.
