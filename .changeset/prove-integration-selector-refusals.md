---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi prove` reports a bad integration selector as a refusal, not a crash.** An `--integration` or `--integration-except` list with a blank item (`a,,b`, a trailing comma) and an `--integration` selector that matches no proof-bearing test now end with a `VALIDATION_FAILED` refusal whose message names the flag and says how to fix the selector, and exit 1. Usage reports counted them as uncaught errors. A loaded test entity without an id is still an error, and its message now names the test and says to run `kibi sync`.
