---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A search card no longer repeats a short statement after its title.** A requirement whose statement is under 40 characters, such as "Login must reject an empty user name.", showed the text twice on its card line, because the closing period the title lacks made the two look different. The comparison now ignores trailing punctuation.

Technical summary: the CLI and the runtime bundle agent-core, so they ship the change too. `cardHeadLine` in `agent-core/src/retrieval.ts` strips trailing whitespace and sentence punctuation from the statement before checking whether the title already contains it.
