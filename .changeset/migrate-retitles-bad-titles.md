---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**`kibi migrate` rewrites cut and key-shaped titles.** Run `kibi migrate --yes` once: a requirement title cut with an ellipsis is derived again from its statement, and a fact title such as `key = value` or `... clause 2` from its claim text. <!-- test: packages/cli/tests/consumer/short-titles-migration.test.ts::a cut requirement title and a key-shaped fact title are derived again, changing only those lines -->

`kibi check --staged` accepts Kibi's own retitle of a firm requirement without new human words, and now refuses a firm requirement's or ADR's title that was changed by hand. <!-- test: packages/cli/tests/consumer/short-titles-migration.test.ts::the commit gate takes Kibi's retitle of a firm rule and refuses a hand-written one -->
