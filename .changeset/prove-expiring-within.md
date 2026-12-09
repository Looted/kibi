---
"@getkibi/cli": minor
---

<!-- release: new -->

**`kibi prove --expiring-within <hours>` re-proves receipts before they expire.** A passing proof receipt is current for seven days, so a test nobody touched turns the proof gate red once its receipt ages out, with no commit having changed anything. `--expiring-within <hours>` (a whole number from 1 to 1000000) is `--stale` judged as if the clock were that many hours later: it selects the tests that would lack a current passing receipt by then. It works with every selector, with `--shard` and with `--list`. The age limit is unchanged.

Kibi's own repository now runs `kibi prove --all --expiring-within 48` daily in a `receipt-refresh` workflow, which opens a pull request into `develop` with the refreshed receipt files and boards it on the merge train. A failing proof fails that run and commits nothing.
