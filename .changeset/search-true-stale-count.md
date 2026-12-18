---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kb_search` reports every stale reason, not only the first ten.** With more than ten stale reasons, the result's `meta` and the answer's stale count stopped at the ten kept for display, with no sign of the rest. The count is now the true one and `meta.staleReasonsTruncated` says when reasons were left out, as `kb_query` already did.
