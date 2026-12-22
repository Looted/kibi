# Third-Party Notices

`@getkibi/plugin-onboarding` bundles a compact quantized `int8` subword embedding table and 4 lightweight `int8` MLP heads distilled exclusively from permissively licensed upstream models:

- **minishlab/potion-retrieval-32M** — MIT License (`https://huggingface.co/minishlab/potion-retrieval-32M`), WordPiece vocabulary and static embedding teacher.
- **Qwen/Qwen3-Embedding-0.6B** — Apache License 2.0 (`https://huggingface.co/Qwen/Qwen3-Embedding-0.6B`), dense semantic embedding distillation teacher.
- **BAAI/bge-reranker-v2-m3** — Apache License 2.0 (`https://huggingface.co/BAAI/bge-reranker-v2-m3`), cross-modal code/test reranking teacher.
- **Qwen/Qwen2.5-Coder-7B-Instruct** — Apache License 2.0 (`https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct`), synthetic multi-language onboarding training corpus generation teacher.

No third-party runtime dependencies are bundled or required at runtime.
