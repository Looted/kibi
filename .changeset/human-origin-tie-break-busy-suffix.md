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

**A busy file's requirement line keeps its guidance, and person-stated rules win ties.** When a file implements so many requirements that its id line exceeds the row budget, the line now drops trailing ids and shows `(+N more)` instead of cutting the "reading a line range narrows them to the code in view" suffix. In retrieval, a current, firm requirement or decision whose origin is a person wins an exact score tie against an imported or agent-captured one (it never outranks a better match).
