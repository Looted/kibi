---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**OpenCode keeps reading `symbols.yaml` when it has a YAML error.** Entries that can still be read are used, and a warning names the file. <!-- test: packages/opencode/tests/file-entity-links-broken-manifest.test.ts::is still read where it can be, and warned about once -->
