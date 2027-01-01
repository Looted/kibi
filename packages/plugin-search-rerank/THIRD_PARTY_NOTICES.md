# Third-party notices

The package ships no model and no ONNX runtime, and redistributes neither. On first use it downloads, on the user's machine:

- [mxbai-rerank-xsmall-v1](https://huggingface.co/mixedbread-ai/mxbai-rerank-xsmall-v1) by Mixedbread (Apache-2.0), revision `b5c6e9da73abc3711f593f705371cdbe9e0fe422`: `onnx/model_quantized.onnx`, `tokenizer.json` and `tokenizer_config.json`, each checked against a pinned SHA-256;
- [`onnxruntime-node`](https://www.npmjs.com/package/onnxruntime-node) and [`onnxruntime-common`](https://www.npmjs.com/package/onnxruntime-common) 1.31.1 by Microsoft (MIT, [licence](https://github.com/microsoft/onnxruntime/blob/main/LICENSE)) from the npm registry, each tarball checked against a pinned sha512.

It depends on `@huggingface/tokenizers` (Apache-2.0).
