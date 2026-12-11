---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-antigravity": patch
"kibi-claude": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**The session brief and the Kibi skills tell an agent to record the condition itself in `restsOn`.** A rule a person makes conditional ("for now", "until ...", "since ...") now has its `restsOn` entry hold what must stay true for the rule to hold, in their words (for example "every customer has under 200 records"), not the cue words, which only show that a condition was stated. The `kibi-usage` and `kibi-decisions` skills, the session brief and the `rests_on` field descriptions say so.
