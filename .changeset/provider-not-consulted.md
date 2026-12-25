---
"@getkibi/cli": patch
---

<!-- release: new -->

**See why a provider wasn't consulted.** `kb_model_requirement`, `kb_semantic_advisor`, `kb_compile_intent` and `kibi doctor` now say when an activated provider such as Jev was skipped and why: the built-in answer was enough, the operation doesn't use it, its key isn't set, or it failed.

`kb_model_requirement` returns a `notConsulted` list, one text line per entry, and a `provider_not_consulted` warning for a missing key or a failed call. `kb_semantic_advisor` and `kb_compile_intent` add the list to `capabilityPlugins` and one text line per entry.

The value of a secret a plugin declares no longer shows up in its failure warnings, even when the provider quotes it in its own error.
