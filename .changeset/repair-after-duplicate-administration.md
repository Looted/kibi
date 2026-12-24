---
"@getkibi/core": patch
---

<!-- release: fix -->
**A long-running engine repairs doubled snapshots too.** The attach-time repair of a branch store that holds triples twice looked for them with `rdf/3`, which also answers both copies once SWI-Prolog has built its duplicate bookkeeping in that process, so the damaged store was left as it was. The repair now compares the store graph's own triples.
