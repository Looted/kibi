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

<!-- release: fix -->

**Rows show the assumption a rule rests on, not the story around it.** Search cards, `kb_query` rows and the read, search and session hooks now pick the `rests_on` entries that carry a condition or stopgap ("for now", "since nobody uses", "until") before the narrative ones, skip an entry that only repeats the requirement's reason, and never cut one mid-clause: an entry of 220 characters or fewer is shown whole, a longer one is cut at a sentence or clause boundary, and a short budget shows fewer entries whole rather than more cut ones. Before, the first two entries were cut to 160 characters from the front, so a long backstory could push out the line that says the rule holds only for now.

Technical summary: `chooseAssumptions` and `clipClause` in `agent-core/src/assumption-text.ts` (also home of the stopgap cue words and `stopgapSentences`, which the upsert notes now import) are used by `describeAssumptions` and `formatCardLine`.

The clause that carries the condition ("nobody", "no one", "only", "for now", "until", "as long as", "assume", "while") is no longer clipped away when an entry is longer than the row's room: the cue clauses are kept whole, other clauses are dropped with an ellipsis only where something was removed, and a row drops `+N more` and shortens its reason before it shortens the condition.
