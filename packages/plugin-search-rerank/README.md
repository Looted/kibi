# Kibi search rerank plugin

This package provides the `kibi.search-rerank.v1` capability. After `kb_search` has fused its word and meaning rankings, a cross-encoder reads the question next to each of the ten leading decision cards and reorders them. A first stage that is already clear is left as it is. The reranker only reorders cards; it never adds or removes one and never takes part in `kb_check` or proofs.

It ships with Kibi and is on by default. It acts only where all of these hold, and otherwise the search answers as it did without it:

- the meaning ranking of a search hints provider was fused in (a search with `hints: false`, or a project that declined the hints plugin, ranks by words alone);
- the optional dependency `onnxruntime-node` loads (version 1.31.1 has no build for Intel Macs);
- the model is in the user's cache.

The first search starts the download (about 96 MB) in a background process and answers without it. The files go to `$XDG_CACHE_HOME/kibi/models` or `~/.cache/kibi/models`, pinned to one revision and verified by SHA-256. A failed download is tried again after six hours. CI runs and test runs never start one. `kibi doctor` says which of these states applies.

Turn it off with `KIBI_SEARCH_RERANK=0` in the environment or in `~/.config/kibi/env` (a project's `.env.kibi` cannot set it), or per project:

```json
{
  "kibi": {
    "declinedPlugins": ["@getkibi/plugin-search-rerank"]
  }
}
```

`KIBI_SEARCH_RERANK=1` also allows it in CI and test runs.

## Confidence label

An answer also carries an advisory label: `governing`, `weak` or `no rule found`. It comes from a small logistic model (`assets/a1-bands.json`) over the scores of the fifteen leading cards, compared with the best scores that 36 questions about unrelated things get from the same knowledge base. Those scores are computed in the background after the first search of a changed knowledge base, so that search has no label; preparing them costs that one search some extra time. The label never hides a result, and `no rule found` is not evidence that nothing governs the question.
