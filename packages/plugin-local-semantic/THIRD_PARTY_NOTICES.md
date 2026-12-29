# Third-Party Notices

`@getkibi/plugin-local-semantic` bundles quantized `int8` static embeddings and lightweight MLP heads distilled exclusively from permissively licensed upstream models:

- **minishlab/potion-retrieval-32M** — MIT License (`https://huggingface.co/minishlab/potion-retrieval-32M`), static backbone and WordPiece vocabulary origin.
- **Qwen/Qwen2.5-7B-Instruct** — Apache License 2.0 (`https://huggingface.co/Qwen/Qwen2.5-7B-Instruct`), training data labelling teacher.
- **BAAI/bge-reranker-v2-m3** — Apache License 2.0 (`https://huggingface.co/BAAI/bge-reranker-v2-m3`), claim-pair reranking teacher.
- **Qwen/Qwen2.5-Coder-7B-Instruct** — Apache License 2.0 (`https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct`), synthetic AST-to-prose training data generation teacher.

No third-party runtime dependencies are bundled or required at runtime.
