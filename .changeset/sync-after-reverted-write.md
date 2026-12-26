---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A plain `kibi sync` follows the files again after a write is reverted.** An approval, symbol or relationship written by `kb_upsert`, `kb_delete`, an applied plan or a proof ingest stayed in the compiled store when its file was put back to what the last sync compiled, until `kibi sync --rebuild`. <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::drops an approval that was written and then reverted --> <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::removes a symbol that was added to a tracked manifest and reverted --> <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::drops a relationship that was written and then reverted --> <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::restores a relationship that was deleted and then reverted --> <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::restores what an applied plan changed and then was reverted --> <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::drops the receipts a proof ingest wrote and then were reverted -->
