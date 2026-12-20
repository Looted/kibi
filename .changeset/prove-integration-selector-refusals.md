---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**`kibi prove` refuses a bad integration selector with `VALIDATION_FAILED` instead of crashing, and an empty selector value no longer proves every test.** <!-- test: packages/cli/tests/consumer/validation-refusals.test.ts::a blank integration selector prints VALIDATION_FAILED and exits 1 --> <!-- test: packages/cli/tests/consumer/validation-refusals.test.ts::an unmatched integration selector prints VALIDATION_FAILED --> An `--integration` or `--integration-except` value with a blank item (`a,,b`, a leading or trailing comma) or with no id at all (`--integration ""`, `--integration " "`), and an `--integration` selector that matches no proof-bearing test, now end with a `VALIDATION_FAILED` refusal whose message names the flag and says how to fix the selector. The command prints `Error [VALIDATION_FAILED]: ...` and exits 1. Behaviour change: an empty or whitespace-only value used to be read as no selector, so a CI line such as `kibi prove --integration "$SUITE"` with `$SUITE` unset proved every test and exited 0; it now fails with exit 1, so a job that relied on that must drop the flag or pass a real id. A blank item inside a list and an unmatched selector used to end in an uncoded error that usage reports counted as a crash. A loaded test entity without an id is still an error, and its message now names the test and says to run `kibi sync`.
