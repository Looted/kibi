---
"@getkibi/cli": patch
---

<!-- release: internal -->

**The modules that read a SQL schema through the SQL plugin are in place.** Nothing calls them yet, so `format: sql` reads migrations as before.

- They pick the `package.json#kibi.schemas` entry that holds a claim's migrations, load the release-qualified plugin, keep one read per process and list what a read depends on. <!-- test: packages/cli/tests/proofs/sql-schema-reader.test.ts::runs the whole entry, once for the same migrations -->
