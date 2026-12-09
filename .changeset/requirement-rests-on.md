---
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/agent-core": minor
"@getkibi/core": minor
"@getkibi/runtime": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-vibe": patch
"kibi-antigravity": patch
---

<!-- release: behaviour, highlight -->

**Requirements record what they rest on.** A requirement can list the assumptions it depends on in `rests_on`, they carry over when it is superseded, and search and hooks show them. Run `kibi migrate` to move to KB schema 21.

A requirement can now record what it rests on. `rests_on` (KB schema 21; `restsOn` in `kb_record`) lists each assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Assumptions now survive a replacement: a requirement that supersedes others keeps their assumptions unless its write sets `rests_on`, and when such a write leaves one out, `kb_upsert` warns and names it. A reason that reads like a stopgap, written with nothing in `rests_on`, gets a note that the assumption belongs there.

`kb_search` cards add a `rests on:` line for a current requirement, the search answer lists `restsOn` with each governing requirement, and the hooks' requirement rows name what a requirement rests on. A cut reason or decision excerpt now keeps its closing sentence after the opening sentences that fit, within the same limit, because a reason often ends on what it depends on.

A commit that restates a requirement's statement now counts as the change the requirement records, so the requirement is no longer shown in doubt because of the commit that changed its code and restated it. The read hooks now head their rows "Kibi requirements linked to the code in view:" and remind once per session that these are the rules of the code in view, not every rule of the task.

Run `kibi migrate` to move a knowledge base to schema 21; nothing is rewritten. Kibi releases before schema 21 drop `rests_on` when they rewrite a requirement, so everyone on a project needs this release or later.
