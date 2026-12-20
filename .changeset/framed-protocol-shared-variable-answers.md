---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**Query answers are read as structured data.** Variable bindings used to be parsed out of the text the Prolog toplevel printed, and that parse misread an answer in which two variables shared one value: the first variable absorbed the rest of the printed line and the second was dropped. Bindings now arrive in length-prefixed frames, so a shared value is reported under each of its variables.

Technical summary: the toplevel prints aliased variables as one chain on a single line (`A = B, B = 1`), and the old line-anchored parse took the whole chain as the first variable's value while the second variable never began a line of its own. The framed protocol carries binding values as individual length-prefixed segments, so aliasing cannot confuse the parse. No query Kibi ships creates shared-variable answers (audited across the goal strings in `packages/cli/src` and `packages/core/src`), so the correction protects goals written from now on rather than repairing output anyone saw. The edge cases are pinned by unit tests in `packages/cli/tests/prolog.test.ts`: shared variables keep their own values, unbound variables are named `_N`, and output a goal writes stays out of the answer.
