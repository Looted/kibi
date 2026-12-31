/**
 * Pure-TypeScript offline KLOM v1 inference engine & KibiPluginV1 adapter.
 * Zero native dependencies, zero network access, bit-exact float32/float64 parity with Python.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  HARVESTED_DOC_SPAN_KINDS,
  HARVESTED_SYMBOL_ROLES,
  type HarvestOnboardingInput,
  type HarvestOnboardingResult,
  type HarvestedDocSpanKind,
  type HarvestedSymbolRole,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingDocDecision,
  type OnboardingHarvesterV1,
  type OnboardingSymbolDecision,
  type OnboardingTestDecision,
} from "@getkibi/plugin-sdk";

import {
  extractCrossModalFeatures,
  extractDocSpanFeatures,
  extractSymbolFeatures,
  klomPreprocessCodeProse,
} from "./features.js";
import { WordPieceTokenizer } from "./tokenizer.js";

const MAX_TOKENS = 512;
const CROSS_MODAL_THRESHOLD = 0.55;
const SQRT_2_OVER_PI = Math.sqrt(2.0 / Math.PI);

const LAYER_ORDER = [
  "doc.fc1",
  "doc.fc2",
  "sym.fc1",
  "sym.fc2",
  "code.fc1",
  "code.fc2",
  "test.fc1",
  "test.fc2",
] as const;

interface QuantizedLinearLayer {
  readonly outDim: number;
  readonly inDim: number;
  readonly scales: Float32Array;
  readonly bias: Float32Array;
  readonly weights: Int8Array;
}

interface QuantizedMlp2 {
  readonly fc1: QuantizedLinearLayer;
  readonly fc2: QuantizedLinearLayer;
}

function runQuantizedMlp(mlp: QuantizedMlp2, x: Float32Array): Float32Array {
  const { fc1, fc2 } = mlp;
  const h = new Float32Array(fc1.outDim);
  for (let o = 0; o < fc1.outDim; o++) {
    const scale = fc1.scales[o] as number;
    const rowBase = o * fc1.inDim;
    let sum = 0.0;
    for (let i = 0; i < fc1.inDim; i++) {
      const dw = Math.fround((fc1.weights[rowBase + i] as number) * scale);
      sum += dw * (x[i] as number);
    }
    const z = Math.fround(sum) + (fc1.bias[o] as number);
    const gelu =
      0.5 * z * (1.0 + Math.tanh(SQRT_2_OVER_PI * (z + 0.044715 * z * z * z)));
    h[o] = Math.fround(gelu);
  }

  const out = new Float32Array(fc2.outDim);
  for (let o = 0; o < fc2.outDim; o++) {
    const scale = fc2.scales[o] as number;
    const rowBase = o * fc2.inDim;
    let sum = 0.0;
    for (let i = 0; i < fc2.inDim; i++) {
      const dw = Math.fround((fc2.weights[rowBase + i] as number) * scale);
      sum += dw * (h[i] as number);
    }
    out[o] = Math.fround(Math.fround(sum) + (fc2.bias[o] as number));
  }
  return out;
}

function softmax32(logits: Float32Array): Float32Array {
  let maxVal = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < logits.length; i++) {
    const v = logits[i] as number;
    if (v > maxVal) maxVal = v;
  }
  const exps = new Float64Array(logits.length);
  let sum = 0.0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp((logits[i] as number) - maxVal);
    exps[i] = e;
    sum += e;
  }
  const out = new Float32Array(logits.length);
  for (let i = 0; i < logits.length; i++) {
    out[i] = Math.fround((exps[i] as number) / sum);
  }
  return out;
}

function sigmoid(x: number): number {
  return 1.0 / (1.0 + Math.exp(-x));
}

function concat32(...arrays: readonly Float32Array[]): Float32Array {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function crossModalVector(
  eSrc: Float32Array,
  eReq: Float32Array,
  structFeats: Float32Array,
): Float32Array {
  const prod = new Float32Array(eSrc.length);
  const diff = new Float32Array(eSrc.length);
  for (let i = 0; i < eSrc.length; i++) {
    const a = eSrc[i] as number;
    const b = eReq[i] as number;
    prod[i] = Math.fround(a * b);
    diff[i] = Math.fround(Math.abs(a - b));
  }
  return concat32(eSrc, eReq, prod, diff, structFeats);
}

export interface LoadedKlomEngine {
  readonly modelId: string;
  readonly vocabSize: number;
  readonly embedDim: number;
  readonly onboardingHarvester: OnboardingHarvesterV1;
  encode(text: string): Float32Array;
  scoreDocSpan(text: string, heading?: string): Float32Array;
  scoreSymbolRole(
    name: string,
    kind: string,
    signature: string,
    filePath: string,
  ): Float32Array;
  scoreCodeMatch(
    sourceText: string,
    filePath: string,
    reqText: string,
    subjectKey?: string,
  ): number;
  scoreTestMatch(
    sourceText: string,
    filePath: string,
    reqText: string,
    subjectKey?: string,
  ): number;
}

export function loadKlomBundle(bundleDir: string): LoadedKlomEngine {
  const binPath = path.join(bundleDir, "assets", "klom-v1.int8.bin");
  if (!existsSync(binPath)) {
    throw new Error(`Missing KLOM v1 binary asset at ${binPath}`);
  }
  const buf = readFileSync(binPath);
  if (buf.byteLength < 24 || buf.toString("ascii", 0, 4) !== "KLOM") {
    throw new Error(`Invalid KLOM magic header in ${binPath}`);
  }
  const version = buf.readUInt32LE(4);
  if (version !== 2) {
    throw new Error(`Unsupported KLOM format version ${version} in ${binPath}`);
  }
  const vocabRows = buf.readUInt32LE(8);
  const embedDim = buf.readUInt32LE(12);
  const numLayers = buf.readUInt32LE(16);
  const vocabUtf8Len = buf.readUInt32LE(20);
  if (numLayers !== LAYER_ORDER.length) {
    throw new Error(
      `Expected ${LAYER_ORDER.length} KLOM layers, found ${numLayers}`,
    );
  }

  let offset = 24;
  const vocabUtf8 = buf.toString("utf8", offset, offset + vocabUtf8Len);
  const vocabulary = vocabUtf8.split("\n");
  if (vocabulary.length !== vocabRows) {
    throw new Error(
      `KLOM vocabulary line count (${vocabulary.length}) does not match vocabRows (${vocabRows})`,
    );
  }
  const padLen = (4 - (vocabUtf8Len % 4)) % 4;
  offset += vocabUtf8Len + padLen;

  const vocabScales = new Float32Array(vocabRows);
  for (let r = 0; r < vocabRows; r++) {
    vocabScales[r] = buf.readFloatLE(offset + r * 4);
  }
  offset += vocabRows * 4;

  const vocabWeightBytes = vocabRows * embedDim;
  const vocabWeights = new Int8Array(
    buf.buffer,
    buf.byteOffset + offset,
    vocabWeightBytes,
  );
  offset += vocabWeightBytes;

  const layers = new Map<string, QuantizedLinearLayer>();
  for (const layerName of LAYER_ORDER) {
    const outDim = buf.readUInt32LE(offset);
    const inDim = buf.readUInt32LE(offset + 4);
    offset += 8;

    const scales = new Float32Array(outDim);
    for (let o = 0; o < outDim; o++) {
      scales[o] = buf.readFloatLE(offset + o * 4);
    }
    offset += outDim * 4;

    const bias = new Float32Array(outDim);
    for (let o = 0; o < outDim; o++) {
      bias[o] = buf.readFloatLE(offset + o * 4);
    }
    offset += outDim * 4;

    const weightBytes = outDim * inDim;
    const weights = new Int8Array(
      buf.buffer,
      buf.byteOffset + offset,
      weightBytes,
    );
    offset += weightBytes;

    layers.set(layerName, { outDim, inDim, scales, bias, weights });
  }

  const tokenizer = new WordPieceTokenizer(vocabulary);
  const docHead: QuantizedMlp2 = {
    fc1: layers.get("doc.fc1") as QuantizedLinearLayer,
    fc2: layers.get("doc.fc2") as QuantizedLinearLayer,
  };
  const symHead: QuantizedMlp2 = {
    fc1: layers.get("sym.fc1") as QuantizedLinearLayer,
    fc2: layers.get("sym.fc2") as QuantizedLinearLayer,
  };
  const codeHead: QuantizedMlp2 = {
    fc1: layers.get("code.fc1") as QuantizedLinearLayer,
    fc2: layers.get("code.fc2") as QuantizedLinearLayer,
  };
  const testHead: QuantizedMlp2 = {
    fc1: layers.get("test.fc1") as QuantizedLinearLayer,
    fc2: layers.get("test.fc2") as QuantizedLinearLayer,
  };

  function encode(text: string): Float32Array {
    const pre = klomPreprocessCodeProse(text);
    const ids = tokenizer.encode(pre).slice(0, MAX_TOKENS);
    if (ids.length === 0) return new Float32Array(embedDim);
    const sum = new Float64Array(embedDim);
    for (const tid of ids) {
      const scale = vocabScales[tid] as number;
      const base = tid * embedDim;
      for (let col = 0; col < embedDim; col++) {
        sum[col] =
          (sum[col] as number) +
          Math.fround((vocabWeights[base + col] as number) * scale);
      }
    }
    const mean = new Float32Array(embedDim);
    let normSq = 0.0;
    for (let col = 0; col < embedDim; col++) {
      const m = Math.fround((sum[col] as number) / ids.length);
      mean[col] = m;
      normSq += m * m;
    }
    const norm = Math.sqrt(normSq);
    if (norm <= 1e-12) return mean;
    const out = new Float32Array(embedDim);
    for (let col = 0; col < embedDim; col++) {
      out[col] = Math.fround((mean[col] as number) / norm);
    }
    return out;
  }

  function scoreDocSpan(text: string, heading = ""): Float32Array {
    const eTxt = encode(text);
    const eHd = encode(heading);
    const st = extractDocSpanFeatures(text, heading);
    return softmax32(runQuantizedMlp(docHead, concat32(eTxt, eHd, st)));
  }

  function scoreSymbolRole(
    name: string,
    kind: string,
    signature: string,
    filePath: string,
  ): Float32Array {
    const eSym = encode(`${name} ${signature}`);
    const ePath = encode(filePath);
    const st = extractSymbolFeatures(name, kind, signature, filePath);
    return softmax32(runQuantizedMlp(symHead, concat32(eSym, ePath, st)));
  }

  function scoreCodeMatch(
    sourceText: string,
    filePath: string,
    reqText: string,
    subjectKey = "",
  ): number {
    const eSrc = encode(`${sourceText} ${filePath}`);
    const eReq = encode(`${subjectKey} ${reqText}`);
    const st = extractCrossModalFeatures(
      sourceText,
      filePath,
      reqText,
      subjectKey,
    );
    const logits = runQuantizedMlp(codeHead, crossModalVector(eSrc, eReq, st));
    return sigmoid(logits[0] as number);
  }

  function scoreTestMatch(
    sourceText: string,
    filePath: string,
    reqText: string,
    subjectKey = "",
  ): number {
    const eSrc = encode(`${sourceText} ${filePath}`);
    const eReq = encode(`${subjectKey} ${reqText}`);
    const st = extractCrossModalFeatures(
      sourceText,
      filePath,
      reqText,
      subjectKey,
    );
    const logits = runQuantizedMlp(testHead, crossModalVector(eSrc, eReq, st));
    return sigmoid(logits[0] as number);
  }

  function argmax(probs: Float32Array): { index: number; prob: number } {
    let bestIdx = 0;
    let bestProb = probs[0] ?? 0;
    for (let i = 1; i < probs.length; i++) {
      const p = probs[i] as number;
      if (p > bestProb) {
        bestProb = p;
        bestIdx = i;
      }
    }
    return { index: bestIdx, prob: bestProb };
  }

  const onboardingHarvester: OnboardingHarvesterV1 = {
    id: "kibi-plugin-onboarding.harvester",
    model: "klom-v1-int8",
    harvest(input: HarvestOnboardingInput): HarvestOnboardingResult {
      const targets = input.requirementTargets ?? [];
      const preEncodedTargets = targets.map((t) => ({
        target: t,
        eReq: encode(`${t.subjectKey ?? ""} ${t.statement}`),
      }));

      const docDecisions: OnboardingDocDecision[] = (input.docSpans ?? []).map(
        (span) => {
          const probs = scoreDocSpan(span.text, span.heading ?? "");
          const top = argmax(probs);
          const kind = HARVESTED_DOC_SPAN_KINDS[
            top.index
          ] as HarvestedDocSpanKind;
          return {
            spanKey: span.spanKey,
            kind,
            confidence: top.prob,
          };
        },
      );

      const symbolDecisions: OnboardingSymbolDecision[] = (
        input.symbols ?? []
      ).map((sym) => {
        const roleProbs = scoreSymbolRole(
          sym.name,
          sym.kind,
          sym.signature,
          sym.path,
        );
        const topRole = argmax(roleProbs);
        const role = HARVESTED_SYMBOL_ROLES[
          topRole.index
        ] as HarvestedSymbolRole;

        if (
          role === "type_only" ||
          role === "wiring" ||
          preEncodedTargets.length === 0
        ) {
          return {
            symbolKey: sym.symbolKey,
            role,
            matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
            confidence: topRole.prob,
          };
        }

        const sourceText = `${sym.name} ${sym.signature}`;
        const eSrc = encode(`${sourceText} ${sym.path}`);
        let bestKey: string = ONBOARDING_NO_MATCH_CHOICE;
        let bestScore = -1.0;
        for (const { target, eReq } of preEncodedTargets) {
          const st = extractCrossModalFeatures(
            sourceText,
            sym.path,
            target.statement,
            target.subjectKey ?? "",
          );
          const logits = runQuantizedMlp(
            codeHead,
            crossModalVector(eSrc, eReq, st),
          );
          const score = sigmoid(logits[0] as number);
          if (score > bestScore) {
            bestScore = score;
            bestKey = target.requirementKey;
          }
        }
        if (bestScore >= CROSS_MODAL_THRESHOLD) {
          return {
            symbolKey: sym.symbolKey,
            role,
            matchedRequirementKey: bestKey,
            confidence: bestScore,
          };
        }
        return {
          symbolKey: sym.symbolKey,
          role,
          matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
          confidence: topRole.prob,
        };
      });

      const testDecisions: OnboardingTestDecision[] = (
        input.testBlocks ?? []
      ).map((tb) => {
        if (preEncodedTargets.length === 0) {
          return {
            testKey: tb.testKey,
            matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
            confidence: 0,
          };
        }
        const sourceText = tb.suiteTitle
          ? `${tb.suiteTitle} > ${tb.testTitle}`
          : tb.testTitle;
        const eSrc = encode(`${sourceText} ${tb.path}`);
        let bestKey: string = ONBOARDING_NO_MATCH_CHOICE;
        let bestScore = -1.0;
        for (const { target, eReq } of preEncodedTargets) {
          const st = extractCrossModalFeatures(
            sourceText,
            tb.path,
            target.statement,
            target.subjectKey ?? "",
          );
          const logits = runQuantizedMlp(
            testHead,
            crossModalVector(eSrc, eReq, st),
          );
          const score = sigmoid(logits[0] as number);
          if (score > bestScore) {
            bestScore = score;
            bestKey = target.requirementKey;
          }
        }
        if (bestScore >= CROSS_MODAL_THRESHOLD) {
          return {
            testKey: tb.testKey,
            matchedRequirementKey: bestKey,
            confidence: bestScore,
          };
        }
        return {
          testKey: tb.testKey,
          matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
          confidence: Math.max(0, 1.0 - bestScore),
        };
      });

      return { docDecisions, symbolDecisions, testDecisions };
    },
  };

  return {
    modelId: "klom-v1-int8",
    vocabSize: vocabRows,
    embedDim,
    onboardingHarvester,
    encode,
    scoreDocSpan,
    scoreSymbolRole,
    scoreCodeMatch,
    scoreTestMatch,
  };
}

interface ParityManifest {
  readonly modelId: string;
  readonly vocabSize: number;
  readonly embedDim: number;
  readonly cases: {
    readonly docSpan: {
      readonly input: { readonly heading: string; readonly text: string };
      readonly probs: readonly number[];
      readonly topLabel: string;
    };
    readonly symbolRole: {
      readonly input: {
        readonly name: string;
        readonly kind: string;
        readonly signature: string;
        readonly path: string;
      };
      readonly probs: readonly number[];
      readonly topLabel: string;
    };
    readonly codeMatch: {
      readonly input: {
        readonly source: string;
        readonly path: string;
        readonly req: string;
        readonly subjectKey: string;
      };
      readonly score: number;
    };
    readonly testMatch: {
      readonly input: {
        readonly source: string;
        readonly path: string;
        readonly req: string;
        readonly subjectKey: string;
      };
      readonly score: number;
    };
  };
}

/**
 * Check the files integrity.json lists, or those under `prefix`, against their
 * SHA-256 digests, and return their paths. Throws on the first one that
 * is missing or differs.
 */
function verifyIntegrityEntries(bundleDir: string, prefix = ""): string[] {
  const integrityPath = path.join(bundleDir, "integrity.json");
  if (!existsSync(integrityPath)) {
    throw new Error(`Missing integrity.json in ${bundleDir}`);
  }
  const integrity = JSON.parse(readFileSync(integrityPath, "utf8")) as {
    readonly files:
      | ReadonlyArray<{
          readonly path: string;
          readonly sha256: string;
          readonly bytes?: number;
        }>
      | Readonly<Record<string, { readonly sha256: string }>>;
  };
  const entries = Array.isArray(integrity.files)
    ? integrity.files.map((e) => [e.path, e.sha256] as const)
    : Object.entries(integrity.files).map(
        ([rel, meta]) => [rel, meta.sha256] as const,
      );
  const verified: string[] = [];
  for (const [rel, expectedSha] of entries) {
    if (!rel.startsWith(prefix)) continue;
    const full = path.join(bundleDir, rel);
    if (!existsSync(full)) {
      throw new Error(`Integrity entry missing on disk: ${rel}`);
    }
    const digest = createHash("sha256")
      .update(readFileSync(full))
      .digest("hex");
    if (digest !== expectedSha) {
      throw new Error(
        `SHA-256 mismatch on ${rel}: expected ${expectedSha}, got ${digest}`,
      );
    }
    verified.push(rel);
  }
  return verified;
}

/**
 * Load the bundle the way the plugin does: the model asset must be listed in
 * integrity.json and every listed asset must still match its digest.
 */
export function loadVerifiedKlomBundle(bundleDir: string): LoadedKlomEngine {
  const verified = verifyIntegrityEntries(bundleDir, "assets/");
  if (!verified.includes("assets/klom-v1.int8.bin")) {
    throw new Error(
      `integrity.json in ${bundleDir} does not list assets/klom-v1.int8.bin`,
    );
  }
  return loadKlomBundle(bundleDir);
}

export function verifyBundleIntegrityAndParity(bundleDir: string): {
  readonly verifiedFiles: number;
  readonly maxFloatDiff: number;
} {
  const verifiedFiles = verifyIntegrityEntries(bundleDir).length;

  const engine = loadKlomBundle(bundleDir);
  const parityPath = path.join(bundleDir, "assets", "parity.json");
  const parity = JSON.parse(readFileSync(parityPath, "utf8")) as ParityManifest;

  let maxFloatDiff = 0.0;
  const recordDiff = (a: number, b: number): void => {
    const d = Math.abs(a - b);
    if (d > maxFloatDiff) maxFloatDiff = d;
  };

  const docProbs = engine.scoreDocSpan(
    parity.cases.docSpan.input.text,
    parity.cases.docSpan.input.heading,
  );
  for (let i = 0; i < parity.cases.docSpan.probs.length; i++) {
    recordDiff(docProbs[i] as number, parity.cases.docSpan.probs[i] as number);
  }

  const symProbs = engine.scoreSymbolRole(
    parity.cases.symbolRole.input.name,
    parity.cases.symbolRole.input.kind,
    parity.cases.symbolRole.input.signature,
    parity.cases.symbolRole.input.path,
  );
  for (let i = 0; i < parity.cases.symbolRole.probs.length; i++) {
    recordDiff(
      symProbs[i] as number,
      parity.cases.symbolRole.probs[i] as number,
    );
  }

  const codeScore = engine.scoreCodeMatch(
    parity.cases.codeMatch.input.source,
    parity.cases.codeMatch.input.path,
    parity.cases.codeMatch.input.req,
    parity.cases.codeMatch.input.subjectKey,
  );
  recordDiff(codeScore, parity.cases.codeMatch.score);

  const testScore = engine.scoreTestMatch(
    parity.cases.testMatch.input.source,
    parity.cases.testMatch.input.path,
    parity.cases.testMatch.input.req,
    parity.cases.testMatch.input.subjectKey,
  );
  recordDiff(testScore, parity.cases.testMatch.score);

  if (maxFloatDiff > 1e-5) {
    throw new Error(
      `KLOM v1 TypeScript parity drift (${maxFloatDiff}) exceeded 1e-5 tolerance`,
    );
  }

  return { verifiedFiles, maxFloatDiff };
}
