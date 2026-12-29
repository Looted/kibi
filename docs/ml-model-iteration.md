# Offline ML Model Iteration & Promotion Process

This document defines how Kibi evaluates, improves, and promotes its offline local neural models (`KSHM`, `KLSM`, and `KLOM`). It is the standing process for future model iterations so weight updates are driven by frozen real-world benchmarks and explicit ship/no-ship criteria rather than ad-hoc training runs.

---

## 1. Model Inventory

All shipped Kibi models run 100% locally in zero-dependency TypeScript with `permissions: { network: false, metered: false, secrets: [] }`, distilled exclusively from permissively licensed upstream teachers (`MIT` or `Apache-2.0`).

| Track / Model Bundle | Package | Runtime Operations | Capability Contract(s) | Format & Components |
| :--- | :--- | :--- | :--- | :--- |
| **Track 1A — `kibi-potion-se-en`** (`KSHM`) | `@getkibi/plugin-search-hints` | `kb_search` | `kibi.search-hints.v1` | `KSHM v1` English SE-domain `int8` static WordPiece table |
| **Track 1B — `kibi-potion-se-multi`** (`KSHM`) | `@getkibi/plugin-search-hints` | `kb_search` | `kibi.search-hints.v1` | `KSHM v1` multilingual (EN/PL/DE/ES/FR/JA/ZH) `int8` static WordPiece table |
| **Track 2 & 3 — `KLSM v7.1`** (`kibi-local-semantic`) | `@getkibi/plugin-local-semantic` | `kb_semantic_advisor`, `kb_compile_intent`, `kb_model`, `kb_plan_bootstrap` | `kibi.semantic-classifier.v1`, `kibi.vocabulary-alignment.v1`, `kibi.property-alignment.v1`, `kibi.ontology-pack.v1` | `KSHM v1` backbone + `KLSM v7.1` `int8` MLP heads (semantic lane, subject alignment + paraphrase comparison, property alignment, 78-schema ontology pack) |
| **Track 4 — `KLOM v1`** (`kibi-onboarding`) | `@getkibi/plugin-onboarding` | `kb_plan_bootstrap` | `kibi.onboarding-harvester.v1` | `KLOM v2` fused `int8` WordPiece backbone + 4 `int8` MLP heads (doc-span harvesting, symbol-role classification, code-match, test-match) |

Training scripts, raw corpora, teacher caches, and historical experiment artifacts live **outside the Git repository** (e.g., an external ML workspace drive) so Git history stays lean and only verified quantized `.bin` bundles and metadata ship in `packages/plugin-*/`.

---

## 2. Non-Negotiable Governance Rules

Every training run and weight update must satisfy four hard invariants:

1. **Lossless Zero-Leakage Eval Seal (`0` collisions):**
   - Every example in every frozen evaluation benchmark must be hashed into the sealed evaluation blocklist (`eval_blocklist_hashes.json`) before corpus generation or training begins.
   - All synthesized training corpora and exported `parity.json` fixtures must pass a recursive `LeakageGuard` audit with **0 collisions** against the seal.
   - Never copy real-world eval examples or failing test cases into training data; generalize the underlying pattern instead.
2. **Permissive-Only Teacher Provenance (`MIT` / `Apache-2.0`):**
   - Only `MIT` or `Apache-2.0` upstream models may be used for distillation, embedding fusion, reranking, or synthetic data generation.
   - Every teacher used to produce a shipped bundle must be listed in the plugin's `catalog.json`, `SBOM.spdx.json`, and `THIRD_PARTY_NOTICES.md`.
3. **Offline & Zero-Dependency Runtime Boundary:**
   - Model plugins declare no runtime `dependencies` (peer dependency on `@getkibi/plugin-sdk` only) and `permissions: { network: false, metered: false, secrets: [] }`.
   - Asset digests are verified via `node scripts/verify-assets.mjs` (`integrity.json`) before weights are loaded or packed.
4. **Bit-Exact Python ↔ TypeScript Parity:**
   - Every exported bundle carries reference input/output vectors in `assets/parity.json`.
   - The TypeScript runtime must match Python's dequantized float32 forward pass to `< 1e-6` max absolute difference across every head.

---

## 3. Frozen Benchmark Suites

Each model family must be evaluated against a **frozen, versioned, real-world benchmark** (never synthetic training templates alone). Synthetic held-out domain splits are useful for fast ablation during training, but they **do not** replace real-repo evaluation.

### 3.1 `KSHM` (`@getkibi/plugin-search-hints`)
- **Benchmark:** Kibi's retrieval evaluation suite (`scripts/retrieval-eval/`) + external local eval runner (`track1`).
- **Slices:** English exact/paraphrase queries, multilingual queries, zero-lexical-overlap concept queries, and negative/off-topic distractors.
- **Metrics:** MRR@10, Recall@5, nDCG@10, and p95 query latency.

### 3.2 `KLSM` (`@getkibi/plugin-local-semantic`)
- **Benchmark:** Real SWI-Prolog convergence harness (`track2`) + frozen real-repo gold suite covering all 4 heads together.
- **Slices:**
  - *Semantic lane:* strict vs observation vs ignore across real specs and ADRs.
  - *Subject & property alignment:* abbreviation convergence (`db_connections` → `database_connections`, `auth_tokens` → `authentication_tokens`), plus **adversarial controls** (exact-match siblings like `temporary_session_cookies` vs `permanent_session_cookies`, `admin_api_tokens` vs `readonly_api_tokens`, `inbound_webhooks` vs `outbound_webhooks`).
  - *Paraphrase comparison:* true restatements vs same-subject non-restatements.
  - *78-schema ontology pack:* real requirement-to-predicate matching across all 78 schemas.
- **Metrics:** Macro F1 per head, **control false-positive rate (must be 0%)**, and exact-match cross-swap count (must be 0).

### 3.3 `KLOM` (`@getkibi/plugin-onboarding`)
- **Benchmark:** Frozen real-repo gold suite sampled from real open-source repositories across TypeScript, Python, Rust, Go, and Java (not synthetic templates).
- **Slices:**
  - *Doc-span harvesting:* real README and design-doc lines **both with and without section headings (`heading=""`)** covering plain natural questions, terse non-modal rules, architecture rationale, current-state observations, and boilerplate/CLI `ignore` lines.
  - *Symbol-role classification:* behavioral functions, type-only declarations, wiring/router setup, and policy constants (`config_invariant`), plus **credential/secret constants** (`*_KEY`, `*_SECRET`, `user:pass@` URLs, high-entropy strings) verifying they never leak literals.
  - *Cross-modal code & test matching:* realistic functions and test blocks matched against candidate requirements, including hard negatives from the same directory.
- **Metrics:** Precision, recall, and F1 **evaluated at Kibi's production confidence floors** (`0.70` for `observation` / `open_question` / `config_invariant`, `0.75` for `normative_intent`, `0.55` for `code_match` / `test_match`) — never argmax accuracy alone.

---

## 4. Promotion Criteria (Ship / No-Ship Gates)

A candidate model bundle may replace shipped weights **only when every gate passes**:

| Gate | Requirement |
| :--- | :--- |
| **Primary Quality Lift** | Beats the currently shipped baseline on the model's frozen real-world benchmark macro metric. |
| **No Silent Sub-Head Regression** | No individual head or critical slice regresses by more than `0.5` percentage points vs the shipped baseline. |
| **Calibration at Production Floors** | Precision and recall pass at the exact confidence thresholds used by Kibi at runtime (`0.70` / `0.75` / `0.55`), preventing over-smoothed softmax regressions. |
| **Zero Leakage** | `0` collisions against `eval_blocklist_hashes.json` across all training data and parity vectors. |
| **Zero Safety / Control Regressions** | `0%` adversarial control false positives (`KLSM`), `0` exact-match cross-swaps, `0` leaked source literals or credentials (`KLOM`). |
| **Python ↔ TS Float Parity** | `maxFloatDiff < 1e-6` across all heads in `assets/parity.json`. |
| **Size & Latency Budgets** | Compressed/raw bundle stays within package budget (`KLOM <= 4 MB`, `KLSM <= 35 MB`, `KSHM <= 35 MB`); cold load + inference within unit-test latency envelope. |
| **Provenance & Integrity** | All teachers are MIT / Apache-2.0; `catalog.json`, `SBOM.spdx.json`, `THIRD_PARTY_NOTICES.md`, and `integrity.json` (`verify-assets.mjs`) are updated and verified. |
| **End-to-End Verification** | Plugin unit tests, CLI route integration tests (e.g. `bootstrap-offline-plugins-cli.test.ts`), `npm pack --dry-run`, and `bun run release:check` all pass. |

---

## 5. Versioned Scoreboard & Run Receipts

Every evaluation run writes an immutable JSON receipt to the external ML workspace (`reports/<model>-<revision>-<YYYYMMDD>.json`) and updates `reports/scoreboard.json` so every iteration has an apples-to-apples history against the currently shipped weights:

```json
{
  "model": "klom",
  "revision": "v1.1.0-a100-qat",
  "evaluatedAt": "2026-12-22T21:00:00Z",
  "binarySha256": "...",
  "binaryBytes": 2620356,
  "evalSealHashes": 8190,
  "leakageCollisions": 0,
  "maxFloatDiff": 1.2e-7,
  "baselineRevision": "v1.0.0",
  "metrics": {
    "docSpanAtFloor": { "precision": 0.92, "recall": 0.84, "f1": 0.88 },
    "symbolRole": { "macroF1": 0.96 },
    "codeMatchAtFloor": { "precision": 0.86, "recall": 0.82, "f1": 0.84 },
    "testMatchAtFloor": { "precision": 0.89, "recall": 0.85, "f1": 0.87 }
  },
  "verdict": "promote"
}
```

When a candidate is promoted into Kibi, the PR's changeset summarizes the measured before/after numbers from that receipt (per `AGENTS.md` release-notes policy).

---

## 6. Repeatable Iteration Loop

1. **Collect real-world failures:** Log misses discovered during dogfooding, PR reviews, or FenceBench runs (capturing input, expected label/target, actual output, and confidence score).
2. **Triage (eval vs training):**
   - If the failure represents an unmeasured real-world pattern, add a clean labeled case to the **frozen eval suite** and regenerate `eval_blocklist_hashes.json`.
   - Diagnose the root cause (e.g., heading-shortcut overfitting, soft-target over-smoothing, missing language idioms, or backbone vocabulary coverage).
3. **Choose the smallest effective training scope:**
   - **Head-only decoupled STE `int8` QAT** (fast, local CPU or GPU): use when the locked `int8` backbone already separates the concepts and only one head's calibration or decision boundary needs improvement. This preserves all other heads byte-for-byte with zero regression risk.
   - **Full multi-teacher backbone + head distillation** (GPU / Colab): use when token coverage, cross-lingual semantics, or cross-modal representation quality is the bottleneck.
4. **Evaluate & audit:** Run the frozen real-world benchmark, zero-leakage audit, and Python↔TS parity check; write the run receipt and diff against `scoreboard.json`.
5. **Apply the promotion gate:** Promote only if every criterion in Section 4 passes; otherwise archive the receipt as `rejected` with the failure reason so future sessions do not repeat the same experiment.
6. **Ship in a dedicated weights PR:**
   - Update `assets/*.bin`, `assets/parity.json`, `catalog.json`, `THIRD_PARTY_NOTICES.md`, and refresh `integrity.json` via `node scripts/verify-assets.mjs --write`.
   - Add regression tests for any newly fixed failure class.
   - Add a changeset citing the measured before/after metrics and linking its proving test.

---

## 7. Next Setup Milestones (Backlog)

Before starting the next retraining cycle, build the missing benchmark infrastructure once so every subsequent iteration is push-button:

1. **Unified eval CLI (`evaluate.ts all`):** Extend the local eval harness to support `track1` (`KSHM`), `track2` (`KLSM`), and `track4` (`KLOM`) under one command that emits standard JSON receipts and updates `reports/scoreboard.json`.
2. **Frozen real-repo gold suite for `KLOM`:** Curate ~300–500 human-verified examples from real open-source repos (heading-less Markdown spans, multi-language code symbols including credential distractors, and code/test pairs), seal them in `eval_blocklist_hashes.json`, and record the `v1.1.0-a100-qat` baseline.
3. **Frozen real-repo gold suite for `KLSM`:** Expand `track2` into a unified 4-head real-repo gold benchmark (lane, subject alignment + controls, property alignment, 78-schema ontology) and record the `KLSM v3` baseline.
4. **Record `KSHM` baseline:** Run `scripts/retrieval-eval/` + `track1` against shipped `kibi-potion-se-en` / `kibi-potion-se-multi` and log the baseline row in `reports/scoreboard.json`.
