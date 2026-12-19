---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi prove` refuses a bad integration selector with `VALIDATION_FAILED` instead of crashing or proving everything.** An `--integration` or `--integration-except` value with a blank item (`a,,b`, a leading or trailing comma) or with no id at all (`--integration ""`, `--integration " "`), and an `--integration` selector that matches no proof-bearing test, now end with a `VALIDATION_FAILED` refusal whose message names the flag and says how to fix the selector. The command prints `Error [VALIDATION_FAILED]: ...` and exits 1. An empty or whitespace-only value used to be read as no selector, so a CI line such as `kibi prove --integration "$SUITE"` with `$SUITE` unset proved every test and exited 0. A loaded test entity without an id is still an error, and its message now names the test and says to run `kibi sync`.
