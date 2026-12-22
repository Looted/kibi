---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**`kb_search` ranks decisions by the meaning of what they link.** When an embedding provider is installed, each decision now enters the fused ranking with the same credited meaning score the related-by-meaning list uses (the mean of its two best scores among its own text and the scenarios, tests and facts it links), instead of its own text's score alone. A decision whose scenarios use the asker's words is no longer pushed down by a neighbour whose own text only sounds closer. On the repository's reworded-question gold set, recall with hints measured 12/20 before and 13/20 after; the main gold set's recall at 3 measured 0.912 both times.
