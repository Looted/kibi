---
"@getkibi/cli": patch
"@getkibi/core": patch
---

<!-- release: fix -->

**Retries of an unsaved branch store repair now stop.** After a duplicate-triple repair, Kibi tries to write the clean snapshot five times. It then stops, says so on stderr, and `kibi status` and `kibi doctor` report it with the file to delete to try again.
