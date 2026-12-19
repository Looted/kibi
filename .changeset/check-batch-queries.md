---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**A full `kibi check` spends less time in the proof evidence floor and in entity reads.** On Kibi's own repository, with an engine that has run a check before, a full check takes about 15.5 s instead of 18.1 s and spends 6.7 s in Prolog instead of 9.4 s (3 runs each); with a cold engine its median is 26.8 s instead of 28.7 s. The evidence floor alone takes 2.0 s instead of 4.4 s, and the engine answers about 112 round trips instead of about 1,000 (161 with a cold engine).

Technical summary: a test is covered by many requirements, and the evidence floor, the coverage evidence and the proof ladder each asked for the test's receipt evidence once per requirement, re-reading the receipt history and re-checking its certificate every time (about 32,000 requests for 1,850 distinct answers). The evidence is now kept per KB generation, proof parameters and accepted scopes, like the requirement proofs, answers every solution the computation gave, and is bypassed inside a transaction. Entities are now read 200 per chunk instead of 25 (200 entities stay under 1 MB of output against the 8 MiB cap, and the Prolog side ends a page at half that cap, so entities with large receipt histories return fewer rows and the next chunk continues after them instead of overflowing the output), and the full-KB projection pages by that chunk size. A differential test compares the kept evidence with the computed one for every receipt state and scope list.
