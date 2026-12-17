---
"@getkibi/agent-core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**A replacing requirement keeps what the replaced one rested on, even when it sends its own `rests_on`.** `kb_upsert` of a requirement that supersedes others now puts back every `rests_on` item (and stopgap sentence of the reason) that the written `rests_on` left out, and says so in the result's warnings and `nextActions`. An item is left out only when `origin.ref` quotes the person saying it no longer holds: a sentence with an ending cue such as "no longer", "gone", "deleted" or "removed" that shares at least two meaningful words with the item. Nothing is refused for this any more; a dry run shows the list that would be stored.

**Search, query and the read hooks show what a closed requirement still rested on.** A current requirement that supersedes a closed one now also shows each item the closed one rested on that its own `rests_on` does not hold, as `still rested on by REQ-old (closed): "…"`: on `kb_search` cards and answers (`stillRestedOn`), in `kb_query` when it returns the requirement's own fields, and in the requirement rows of the read, search and session hooks.
