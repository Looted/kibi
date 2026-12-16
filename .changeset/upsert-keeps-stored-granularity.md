---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Updating a stored symbol keeps the granularity fields it leaves out.** Re-upserting a symbol that links a whole file, with its `sourceFile` and a new relationship but without `granularity_reason` or `symbol_role`, is no longer refused with `SYMBOL_GRANULARITY_VIOLATION` when the stored symbol already carries an allowed reason. The check judges the symbol as it will be stored: fields the payload sets win, fields it leaves out come from the stored symbol. The stored role and reason stay with the file they were recorded for, so a payload that moves the symbol to another file is judged against that file and needs its own reason there. Creating a symbol is judged as before.

Technical summary: `validateUpsertForCommit` runs `validateSymbolGranularity` once, after the stored entity lookup, and always passes the stored-entity reader (read only for a symbol that links a requirement or test). `withStoredSymbolLocation` falls back to the stored `title` and `sourceFile`, and to `symbol_role` and `granularity_reason` only when the merged `sourceFile` equals the stored one.
