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

**A read row keeps its reason.** On the rows of the read and search hooks, each row's why now gets at least 120 characters (or its whole purpose sentence when that is shorter) before any optional part: a long title and the file path give way first, then the lowest-ranked row is left out of the event, so the top row is no longer cut to a fragment while a lower row keeps its full text. A reason is cut at a sentence or clause boundary where it has one. The limits of three rows per event, five for a whole file and 1,000 and 1,500 characters are unchanged.

Technical summary: `rowText` in `read-context.ts` builds each row from its identity part, the reason's floor, its assumptions and then any extension of the reason, and returns nothing when the floor does not fit what is left of the event.
