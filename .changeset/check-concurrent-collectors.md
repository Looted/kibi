---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**A full `kibi check` overlaps its TypeScript work with the engine's answers.** On Kibi's own repository, with an engine that has run a check before, a full check takes about 14.4 s instead of 16.7 s (3 runs each, 13% less); with a cold engine it takes 21.0 s instead of 24.3 s (1 run each). `kibi check --changed` is unchanged: it runs the commit gate, which does not use these collectors.

Technical summary: `kibi check` and `kb_check` ran about twenty collectors one after another, so the engine sat idle while TypeScript read manifests and parsed sources, and TypeScript sat idle while the engine answered. The collectors now start together, the long engine queries first (the engine still answers one query at a time and the client queues the rest), and the full quality scan reads the KB while the rules still run and takes the set of flagged entities when it has it. Findings are merged in the same fixed order as before, so the output is byte-identical; when collectors fail, every one is waited for and the failure of the first in that order is reported, with no unhandled rejection. The steps that share the source analysis cache still run one after the other.
