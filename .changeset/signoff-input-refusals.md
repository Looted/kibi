---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi signoff --questions` refuses bad input instead of crashing.** A questions file that is missing or unreadable, standard input that cannot be read, invalid JSON, a question without a `statement`, a wrong `firmness` or a field of the wrong type, and an unknown `--format` are now refused with a coded error (`INPUT_READ_FAILED` or `VALIDATION_FAILED`) and a message that says what to pass instead. Before, each of them ended as an unexpected exception.
