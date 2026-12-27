---
"@getkibi/core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: new -->

**Two diagnostics for knowledge that never meets.** `subject-namespace-split` reports one subject area written both with and without the prefix most subjects share (a first segment that is a subject of its own is not such a prefix), and `property-key-restates-claim` reports a grounded property key of seven or more words. Both are advice in `kibi check` and in the write result, and neither fails the check. <!-- test: packages/cli/tests/consumer/grounded-subjects.test.ts::an area written with and without the common prefix is advice -->

Technical summary: both are advisory Prolog rules in `semantic_quality.pl`, registered in the rule registry (`property-key-restates-claim` at severity info). A knowledge base that uses many one-off property keys will see one line for each.
