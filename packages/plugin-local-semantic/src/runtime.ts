/**
 * Pure-TypeScript offline KSHM v1 + KLSM v1/v2/v3 inference engine & KibiPluginV1 adapter.
 * Zero native dependencies, zero network access, double-precision deterministic accumulation.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  NEW_PROPERTY_CHOICE,
  NEW_SUBJECT_CHOICE,
  type OntologyMatchCandidate,
  type OntologyPackV1,
  type PredicateSchemaDefinition,
  type PropertyAlignmentV1,
  type PropertyCandidate,
  type PropertyRankingClause,
  type PropertyRankingDecision,
  SEMANTIC_LANES,
  type SemanticClassificationDecision,
  type SemanticClassifierV1,
  type VocabularyAlignmentV1,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";
import {
  PAIR_STRUCT_DIM,
  SINGLE_STRUCT_DIM,
  detectOperatorDirection,
  extractPairFeatures,
  extractQuantities,
  extractSingleFeatures,
} from "./structural-features.js";
import { WordPieceTokenizer } from "./tokenizer.js";

const MAX_TOKENS = 512;

interface OntologySchemaCatalogEntry {
  readonly schemaId: string;
  readonly catalogId?: string;
  readonly predicateName: string;
  readonly arity: number;
  readonly argumentNames: readonly string[];
  readonly argumentTypes: readonly string[];
  readonly argumentDescriptions?: readonly string[];
  readonly description?: string;
  readonly aliases?: readonly string[];
  readonly examples?: readonly string[];
  readonly argumentConstants?: Readonly<Record<string, readonly string[]>>;
  readonly argumentAliases?: Readonly<
    Record<string, Readonly<Record<string, string>>>
  >;
}

interface BundledOntologyCatalog {
  readonly closedVocabularies?: Readonly<
    Record<
      string,
      {
        readonly constants: readonly string[];
        readonly aliases?: Readonly<Record<string, string>>;
      }
    >
  >;
  readonly schemas: readonly OntologySchemaCatalogEntry[];
}

interface LoadedKshmModel {
  readonly id: string;
  readonly rows: number;
  readonly dims: number;
  readonly tokenizer: WordPieceTokenizer;
  encode(text: string): Float32Array;
  encode64(text: string): Float64Array;
}

function findKshmAssetPath(assetsDir: string): string {
  const candidates = readdirSync(assetsDir).filter(
    (name) => name.endsWith(".int8.bin") && !name.endsWith(".klsm.int8.bin"),
  );
  const preferred =
    candidates.find((name) => name === "backbone.kshm.int8.bin") ??
    candidates.find((name) => name === "potion-retrieval-32M.int8.bin") ??
    candidates[0];
  if (!preferred) {
    throw new Error(`No KSHM *.int8.bin file found in ${assetsDir}`);
  }
  return path.join(assetsDir, preferred);
}

function loadKshmFromDirectory(
  bundleOrAssetsDir: string,
  label = "colab-kshm",
): LoadedKshmModel {
  const assetsDir = existsSync(path.join(bundleOrAssetsDir, "assets"))
    ? path.join(bundleOrAssetsDir, "assets")
    : bundleOrAssetsDir;
  const binPath = findKshmAssetPath(assetsDir);
  const vocabPath = path.join(assetsDir, "vocab.txt");
  const table = readFileSync(binPath);
  if (table.toString("ascii", 0, 4) !== "KSHM" || table.readUInt32LE(4) !== 1) {
    throw new Error(`Invalid KSHM v1 header in ${binPath}`);
  }
  const rows = table.readUInt32LE(8);
  const dims = table.readUInt32LE(12);
  const scales = Float64Array.from({ length: rows }, (_, row) =>
    table.readFloatLE(16 + row * 4),
  );
  const weights = new Int8Array(
    table.buffer,
    table.byteOffset + 16 + rows * 4,
    rows * dims,
  );
  const vocabulary = readFileSync(vocabPath, "utf8").trimEnd().split("\n");
  if (vocabulary.length !== rows) {
    throw new Error(
      `Vocabulary has ${vocabulary.length} lines for ${rows} KSHM rows`,
    );
  }
  const tokenizer = new WordPieceTokenizer(vocabulary);
  const digest = createHash("sha256").update(table).digest("hex").slice(0, 12);

  function encode64(text: string): Float64Array {
    const ids = tokenizer
      .encode(text)
      .filter((tid) => tid !== tokenizer.unkId)
      .slice(0, MAX_TOKENS);
    const sum = new Float64Array(dims);
    for (const tid of ids) {
      const scale = scales[tid] as number;
      const base = tid * dims;
      for (let col = 0; col < dims; col++) {
        sum[col] =
          (sum[col] as number) + (weights[base + col] as number) * scale;
      }
    }
    let normSq = 0;
    for (let col = 0; col < dims; col++)
      normSq += (sum[col] as number) * (sum[col] as number);
    const norm = Math.sqrt(normSq);
    if (norm === 0) return new Float64Array(dims);
    const f32 = Float32Array.from(sum, (v) => v / norm);
    return Float64Array.from(f32);
  }

  return {
    id: `${label}-${digest}`,
    rows,
    dims,
    tokenizer,
    encode(text: string): Float32Array {
      return Float32Array.from(encode64(text));
    },
    encode64,
  };
}

interface KlsmTensorSpec {
  readonly name: string;
  readonly outDim: number;
  readonly inDim: number;
  readonly scalesOffset: number;
  readonly scalesBytes: number;
  readonly biasOffset: number;
  readonly biasBytes: number;
  readonly weightsOffset: number;
  readonly weightsBytes: number;
}

interface KlsmHeader {
  readonly format: "kibi.klsm.v1";
  readonly embedDim: number;
  readonly singleStructDim: number;
  readonly pairStructDim: number;
  readonly activation: "gelu_tanh";
  readonly calibration: Readonly<Record<string, number>>;
  readonly tensors: readonly KlsmTensorSpec[];
}

interface QuantizedLinearLayer {
  readonly outDim: number;
  readonly inDim: number;
  readonly scales: Float64Array;
  readonly bias: Float64Array;
  readonly weights: Int8Array;
}

function linearForward(
  x: Float64Array,
  layer: QuantizedLinearLayer,
): Float64Array {
  if (x.length !== layer.inDim) {
    throw new Error(
      `Input dim ${x.length} mismatches layer inDim ${layer.inDim}`,
    );
  }
  const out = new Float64Array(layer.outDim);
  for (let o = 0; o < layer.outDim; o++) {
    let acc = 0.0;
    const rowBase = o * layer.inDim;
    for (let i = 0; i < layer.inDim; i++) {
      acc += (layer.weights[rowBase + i] as number) * (x[i] as number);
    }
    out[o] = (layer.bias[o] as number) + (layer.scales[o] as number) * acc;
  }
  return out;
}

const SQRT_2_OVER_PI = Math.sqrt(2.0 / Math.PI);

function geluTanhInPlace(v: Float64Array): Float64Array {
  for (let i = 0; i < v.length; i++) {
    const x = v[i] as number;
    v[i] =
      0.5 * x * (1.0 + Math.tanh(SQRT_2_OVER_PI * (x + 0.044715 * x * x * x)));
  }
  return v;
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1.0 / (1.0 + z);
  }
  const z = Math.exp(x);
  return z / (1.0 + z);
}

function softmax(logits: Float64Array): Float64Array {
  let maxVal = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < logits.length; i++)
    if ((logits[i] as number) > maxVal) maxVal = logits[i] as number;
  let sum = 0.0;
  const exps = new Float64Array(logits.length);
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp((logits[i] as number) - maxVal);
    exps[i] = e;
    sum += e;
  }
  for (let i = 0; i < logits.length; i++) exps[i] = (exps[i] as number) / sum;
  return exps;
}

function concat64(...arrays: Float64Array[]): Float64Array {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Float64Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function pairInteraction(
  u: Float64Array,
  v: Float64Array,
  pFeats: Float64Array,
): Float64Array {
  const diff = new Float64Array(u.length);
  const prod = new Float64Array(u.length);
  for (let i = 0; i < u.length; i++) {
    diff[i] = Math.abs((u[i] as number) - (v[i] as number));
    prod[i] = (u[i] as number) * (v[i] as number);
  }
  return concat64(u, v, diff, prod, pFeats);
}

function pairVectorOnly(u: Float64Array, v: Float64Array): Float64Array {
  const diff = new Float64Array(u.length);
  const prod = new Float64Array(u.length);
  for (let i = 0; i < u.length; i++) {
    diff[i] = Math.abs((u[i] as number) - (v[i] as number));
    prod[i] = (u[i] as number) * (v[i] as number);
  }
  return concat64(u, v, diff, prod);
}

function kibiNormalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function kibiSingularize(value: string): string {
  if (value === "status" || value === "results") return value;
  return value.endsWith("s") && value.length > 3 ? value.slice(0, -1) : value;
}

function kibiNormalizeSubjectKey(value: string): string {
  const nk = kibiNormalizeKey(value);
  if (!nk) return "";
  return nk.split("_").filter(Boolean).map(kibiSingularize).join(".");
}

function inferPropertyDimension(text: string, explicitDim?: string): string {
  if (explicitDim?.trim() && explicitDim.trim().toLowerCase() !== "unknown") {
    return explicitDim.trim().toLowerCase();
  }
  const qs = extractQuantities(text);
  if (qs[0]) return qs[0].dimension;
  return "unknown";
}

function dimensionsIncompatible(dimA: string, dimB: string): boolean {
  const a = (dimA || "unknown").toLowerCase();
  const b = (dimB || "unknown").toLowerCase();
  if (a === "unknown" || b === "unknown") return false;
  return a !== b;
}

const SPAN_PIVOT_RE =
  /(?:\s*[,;:]\s*|(?:^|\s+)(?<cue>must\s+not\s+be|shall\s+not\s+be|should\s+not\s+be|must\s+be|shall\s+be|should\s+be|must\s+not|shall\s+not|should\s+not|may\s+not|cannot|can\s+not|must|shall|should|whenever|when|unless|except\s+when|except|until|before|after|while|if|instead\s+of|transitions|transition|switches|switch|escalates|escalate|retries|retry|retains|retain|retained|merges|merge|requires|require|owned\s+by|forbids|forbid|forbidden|prohibits|prohibit|prohibited|allows|allow|allowed|permits|permit|permitted|denies|deny|denied|commits|commit|discards|discard|sits|sit|from|into|onto|between|against|within|across|under|over|through|via|upon|for|with|by|on|in|to|at|of|is|are|stays|stay|remains|remain)\s+)/gi;
const LEADING_ARTICLE_RE = /^(?:the|a|an|all|any|each|every|its|their)\s+/i;
const EDGE_PUNCT_RE = /^[\s.,;:!?()"'`]+|[\s.,;:!?()"'`]+$/g;

function extractCandidateSpans(
  statement: string,
): Array<readonly [cleanSpan: string, cue: string]> {
  const spans: Array<readonly [string, string]> = [];
  const seenClean = new Set<string>();
  let lastEnd = 0;
  let prevCue = "start";

  for (const m of statement.matchAll(SPAN_PIVOT_RE)) {
    const startIdx = m.index ?? 0;
    const rawChunk = statement.slice(lastEnd, startIdx);
    const cleaned = rawChunk
      .replace(EDGE_PUNCT_RE, "")
      .replace(LEADING_ARTICLE_RE, "")
      .trim();
    if (cleaned && kibiNormalizeKey(cleaned)) {
      const keyLow = cleaned.toLowerCase();
      if (!seenClean.has(keyLow)) {
        seenClean.add(keyLow);
        spans.push([cleaned, prevCue]);
      }
    }
    const cueGrp = m.groups?.cue;
    prevCue = cueGrp
      ? cueGrp.toLowerCase().trim().split(/\s+/).join(" ")
      : "clause";
    lastEnd = startIdx + m[0].length;
  }

  const tailChunk = statement.slice(lastEnd);
  const cleanedTail = tailChunk
    .replace(EDGE_PUNCT_RE, "")
    .replace(LEADING_ARTICLE_RE, "")
    .trim();
  if (cleanedTail && kibiNormalizeKey(cleanedTail)) {
    const keyLow = cleanedTail.toLowerCase();
    if (!seenClean.has(keyLow)) {
      seenClean.add(keyLow);
      spans.push([cleanedTail, prevCue]);
    }
  }

  if (spans.length === 0) {
    const fallback = statement.replace(EDGE_PUNCT_RE, "").trim() || "entity";
    spans.push([fallback, "start"]);
  }
  return spans.slice(0, 16);
}

function formatContextualSpan(
  cleanSpan: string,
  cue: string,
  idx: number,
  total: number,
): string {
  const pos = idx === 0 ? "first" : idx === total - 1 ? "last" : "mid";
  return `${pos} ${cue} ${cleanSpan}`.trim();
}

function slotPromptText(
  schema: OntologySchemaCatalogEntry,
  slotIdx: number,
): string {
  const argName = schema.argumentNames[slotIdx] ?? "";
  const argType = schema.argumentTypes[slotIdx] ?? "";
  const descs = schema.argumentDescriptions ?? [];
  const argDesc = slotIdx < descs.length ? (descs[slotIdx] ?? "") : "";
  return `${schema.predicateName} ${argName} (${argType}): ${argDesc}`.trim();
}

function resolveClosedSlotSpec(
  schema: OntologySchemaCatalogEntry,
  slotIdx: number,
  closedVocabs: BundledOntologyCatalog["closedVocabularies"],
): { constants: readonly string[]; aliases: Record<string, string> } | null {
  const argName = schema.argumentNames[slotIdx] ?? "";
  const argType = schema.argumentTypes[slotIdx] ?? "";
  let constants: readonly string[] | null = null;
  const aliases: Record<string, string> = {};

  if (closedVocabs?.[argType]) {
    const cv = closedVocabs[argType] as NonNullable<
      (typeof closedVocabs)[string]
    >;
    constants = [...cv.constants];
    for (const [k, v] of Object.entries(cv.aliases ?? {})) {
      aliases[k.toLowerCase()] = v;
    }
  }
  const schemaConsts = schema.argumentConstants?.[argName];
  if (schemaConsts && schemaConsts.length > 0) {
    constants = [...schemaConsts];
  }
  const schemaAliases = schema.argumentAliases?.[argName];
  if (schemaAliases) {
    for (const [k, v] of Object.entries(schemaAliases)) {
      aliases[k.toLowerCase()] = v;
    }
  }
  if (!constants || constants.length === 0) return null;
  return { constants, aliases };
}

function schemaUsesDottedSubject(schema: OntologySchemaCatalogEntry): boolean {
  const ex = schema.examples?.[0];
  if (!ex) return false;
  const lp = ex.indexOf("(");
  const rp = ex.indexOf(")");
  if (lp < 0 || rp <= lp) return false;
  const firstArg = (ex.slice(lp + 1, rp).split(",")[0] ?? "").trim();
  return firstArg.includes(".");
}

function formatQuantityNumber(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return String(Number(val.toPrecision(6)));
}

export interface LoadedKlsmEngine {
  readonly modelLabel: string;
  readonly backbone: LoadedKshmModel;
  readonly header: KlsmHeader;
  readonly semanticClassifier: SemanticClassifierV1;
  readonly vocabularyAlignment: VocabularyAlignmentV1;
  readonly propertyAlignment?: PropertyAlignmentV1;
  readonly ontologyPack?: OntologyPackV1;
  readonly plugin: KibiPluginV1;
  scoreClaimPairDetailed(
    leftText: string,
    rightText: string,
  ): {
    sameObligation: boolean;
    probability: number;
    confidence: number;
    hardConflictVeto: boolean;
  };
}

export function loadKlsmBundle(bundleDir: string): LoadedKlsmEngine {
  const assetsDir = existsSync(path.join(bundleDir, "assets"))
    ? path.join(bundleDir, "assets")
    : bundleDir;
  const backbone = loadKshmFromDirectory(assetsDir, "klsm-backbone");
  const klsmPath = path.join(assetsDir, "heads.klsm.int8.bin");
  const buf = readFileSync(klsmPath);
  if (buf.toString("ascii", 0, 4) !== "KLSM" || buf.readUInt32LE(4) !== 1) {
    throw new Error(`Invalid KLSM v1 header in ${klsmPath}`);
  }
  const headerLen = buf.readUInt32LE(8);
  const header = JSON.parse(
    buf.toString("utf8", 12, 12 + headerLen).trim(),
  ) as KlsmHeader;
  if (
    header.format !== "kibi.klsm.v1" ||
    header.embedDim !== backbone.dims ||
    header.singleStructDim !== SINGLE_STRUCT_DIM ||
    header.pairStructDim !== PAIR_STRUCT_DIM
  ) {
    throw new Error(
      `KLSM header shape mismatch against backbone dims=${backbone.dims}`,
    );
  }

  const payloadStart = 12 + headerLen;
  const layers = new Map<string, QuantizedLinearLayer>();
  for (const spec of header.tensors) {
    const scales = Float64Array.from({ length: spec.outDim }, (_, r) =>
      buf.readFloatLE(payloadStart + spec.scalesOffset + r * 4),
    );
    const bias = Float64Array.from({ length: spec.outDim }, (_, r) =>
      buf.readFloatLE(payloadStart + spec.biasOffset + r * 4),
    );
    const weights = new Int8Array(
      buf.buffer,
      buf.byteOffset + payloadStart + spec.weightsOffset,
      spec.outDim * spec.inDim,
    );
    layers.set(spec.name, {
      outDim: spec.outDim,
      inDim: spec.inDim,
      scales,
      bias,
      weights,
    });
  }

  const getLayer = (name: string): QuantizedLinearLayer => {
    const found = layers.get(name);
    if (!found) throw new Error(`Missing KLSM tensor '${name}'`);
    return found;
  };

  const laneFc1 = getLayer("lane_fc1");
  const laneFc2 = getLayer("lane_fc2");
  const subjectFc1 = getLayer("subject_fc1");
  const subjectFc2 = getLayer("subject_fc2");
  const claimFc1 = getLayer("claim_fc1");
  const claimFc2 = getLayer("claim_fc2");

  const propertyFc1 = layers.get("property_fc1");
  const propertyFc2 = layers.get("property_fc2");
  const ontologyProtos = layers.get("ontology_protos");
  const ontologyFc1 = layers.get("ontology_fc1");
  const ontologyFc2 = layers.get("ontology_fc2");
  const slotFc1 = layers.get("slot_fc1");
  const slotFc2 = layers.get("slot_fc2");

  const ontologySchemasPath = path.join(assetsDir, "ontology-schemas.json");
  const ontologyCatalog = existsSync(ontologySchemasPath)
    ? (JSON.parse(
        readFileSync(ontologySchemasPath, "utf8"),
      ) as BundledOntologyCatalog)
    : undefined;

  const cal = header.calibration;
  const featVer = Math.round(cal.feature_version ?? 1);
  const klsmHash = createHash("sha256").update(buf).digest("hex").slice(0, 12);
  const modelLabel = `kibi-local-semantic@${klsmHash}/int8`;

  function humanizeSubjectKey(key: string): string {
    return key
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .split(/[._/\-\s]+/)
      .filter(Boolean)
      .join(" ");
  }

  function symmetricDiffTexts(
    leftText: string,
    rightText: string,
  ): readonly [string, string] {
    const lToks = Array.from(
      leftText
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .matchAll(/[a-z0-9]+/g),
      (m) => m[0],
    );
    const rToks = Array.from(
      rightText
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .matchAll(/[a-z0-9]+/g),
      (m) => m[0],
    );
    const lSet = new Set(lToks);
    const rSet = new Set(rToks);
    return [
      lToks.filter((t) => !rSet.has(t)).join(" "),
      rToks.filter((t) => !lSet.has(t)).join(" "),
    ];
  }

  function scoreClaimPairDetailed(leftText: string, rightText: string) {
    const u = backbone.encode64(leftText);
    const v = backbone.encode64(rightText);
    const pFeats = extractPairFeatures(leftText, rightText, 0.0);
    const hardConflict =
      (pFeats[9] as number) > 0.5 ||
      (pFeats[15] as number) > 0.5 ||
      (pFeats[16] as number) > 0.5 ||
      (pFeats[20] as number) > 0.5;
    let inp: Float64Array;
    if (claimFc1.inDim === 8 * backbone.dims + PAIR_STRUCT_DIM) {
      const [onlyL, onlyR] = symmetricDiffTexts(leftText, rightText);
      const du = backbone.encode64(onlyL);
      const dv = backbone.encode64(onlyR);
      const diffU = new Float64Array(u.length);
      const prodU = new Float64Array(u.length);
      const diffD = new Float64Array(du.length);
      const prodD = new Float64Array(du.length);
      for (let i = 0; i < u.length; i++) {
        diffU[i] = Math.abs((u[i] as number) - (v[i] as number));
        prodU[i] = (u[i] as number) * (v[i] as number);
        diffD[i] = Math.abs((du[i] as number) - (dv[i] as number));
        prodD[i] = (du[i] as number) * (dv[i] as number);
      }
      inp = concat64(u, v, diffU, prodU, du, dv, diffD, prodD, pFeats);
    } else {
      inp = pairInteraction(u, v, pFeats);
    }
    const h = geluTanhInPlace(linearForward(inp, claimFc1));
    const logit = linearForward(h, claimFc2)[0] as number;
    let prob = sigmoid(logit / Math.max(cal.claim_temp ?? 1.0, 1e-3));
    if (hardConflict && (cal.enforce_structural_veto ?? 1.0) > 0.5) {
      prob = Math.min(prob, 0.02);
    }
    const threshold = cal.claim_threshold ?? 0.5;
    const sameObligation = prob >= threshold;
    const confidence = sameObligation ? prob : 1.0 - prob;
    return {
      sameObligation,
      probability: prob,
      confidence,
      hardConflictVeto: hardConflict,
    };
  }

  const semanticClassifier: SemanticClassifierV1 = {
    id: "local-semantic-classifier",
    model: modelLabel,
    classify(input) {
      const decisions: SemanticClassificationDecision[] =
        input.propositions.map((prop) => {
          const emb = backbone.encode64(prop.statement);
          const sFeats = extractSingleFeatures(
            prop.statement,
            prop.signals?.map((s) => s.kind) ?? [],
            prop.normative,
          );
          const inp = concat64(emb, sFeats);
          const h = geluTanhInPlace(linearForward(inp, laneFc1));
          const out = linearForward(h, laneFc2);
          const laneTemp = Math.max(cal.lane_temp ?? 1.0, 1e-3);
          const laneLogits = Float64Array.from(
            { length: 5 },
            (_, idx) => (out[idx] as number) / laneTemp,
          );
          const probs = softmax(laneLogits);
          let bestIdx = 0;
          for (let idx = 1; idx < 5; idx++) {
            if ((probs[idx] as number) > (probs[bestIdx] as number))
              bestIdx = idx;
          }
          const ambProb = sigmoid(
            (out[5] as number) / Math.max(cal.ambiguity_temp ?? 1.0, 1e-3),
          );
          return {
            claimKey: prop.claimKey,
            lane: SEMANTIC_LANES[bestIdx] as (typeof SEMANTIC_LANES)[number],
            confidence: probs[bestIdx] as number,
            ambiguity: {
              ambiguous: ambProb >= (cal.ambiguity_threshold ?? 0.5),
              confidence: ambProb,
            },
            ...(prop.signals
              ? { signals: prop.signals.map((s) => s.kind) }
              : {}),
          };
        });
      return { decisions };
    },
  };

  const vocabularyAlignment: VocabularyAlignmentV1 = {
    id: "local-vocabulary-alignment",
    model: modelLabel,
    rankSubjects(input) {
      const decisions = input.clauses.map((clause) => {
        if (clause.candidates.length === 0) {
          return {
            claimKey: clause.claimKey,
            choice: NEW_SUBJECT_CHOICE,
            confidence: 1.0,
          };
        }
        const proposed = clause.proposedSubjectKey ?? "";
        const uText =
          featVer >= 2 && proposed
            ? `${clause.text}\n${humanizeSubjectKey(proposed)}`.trim()
            : clause.text;
        const u = backbone.encode64(uText);
        const topCandidates = clause.candidates.slice(0, 5);
        const scores: number[] = [];
        for (let idx = 0; idx < topCandidates.length; idx++) {
          const cand = topCandidates[idx] as NonNullable<
            (typeof topCandidates)[number]
          >;
          const desc = [
            cand.title ?? cand.subjectKey,
            ...(cand.requirementTitles ?? []).slice(0, 3),
          ].join(" | ");
          const vText =
            featVer >= 2
              ? `${humanizeSubjectKey(cand.subjectKey)} | ${desc}`
              : desc;
          const v = backbone.encode64(vText);
          const pFeats = extractPairFeatures(
            `${clause.text} ${clause.proposedSubjectKey ?? ""}`,
            `${cand.subjectKey} ${desc}`,
            cand.score,
          );
          const inp = pairInteraction(u, v, pFeats);
          const h = geluTanhInPlace(linearForward(inp, subjectFc1));
          const logit = linearForward(h, subjectFc2)[0] as number;
          const prob = sigmoid(logit / Math.max(cal.subject_temp ?? 1.0, 1e-3));
          scores.push(prob);
        }
        let bestIdx = 0;
        for (let i = 1; i < scores.length; i++) {
          if ((scores[i] as number) > (scores[bestIdx] as number)) bestIdx = i;
        }
        const bestProb = scores[bestIdx] as number;
        let secondProb = 0.0;
        for (let i = 0; i < scores.length; i++) {
          if (i !== bestIdx && (scores[i] as number) > secondProb)
            secondProb = scores[i] as number;
        }
        const minProb = cal.subject_reuse_threshold ?? 0.5;
        const marginFloor = cal.subject_margin_floor ?? 1.0;
        const marginDelta = cal.subject_margin_delta ?? 1.0;
        const reuse =
          bestProb >= minProb ||
          (bestProb >= marginFloor && bestProb - secondProb >= marginDelta);

        if (!reuse) {
          return {
            claimKey: clause.claimKey,
            choice: NEW_SUBJECT_CHOICE,
            confidence: 1.0 - bestProb,
          };
        }
        return {
          claimKey: clause.claimKey,
          choice: topCandidates[bestIdx]?.subjectKey ?? NEW_SUBJECT_CHOICE,
          confidence: bestProb,
        };
      });
      return { decisions };
    },
    compareClaims(input) {
      const judgments = input.pairs.map((pair) => {
        const res = scoreClaimPairDetailed(
          pair.left.claimText,
          pair.right.claimText,
        );
        return {
          pairKey: pair.pairKey,
          sameObligation: res.sameObligation,
          confidence: res.confidence,
        };
      });
      return { judgments };
    },
  };

  let propertyAlignment: PropertyAlignmentV1 | undefined;
  if (propertyFc1 && propertyFc2) {
    const pFc1 = propertyFc1;
    const pFc2 = propertyFc2;
    propertyAlignment = {
      id: "local-property-alignment",
      model: modelLabel,
      rankProperties(input) {
        const decisions: PropertyRankingDecision[] = input.clauses.map(
          (clause) => {
            if (clause.candidates.length === 0) {
              return {
                claimKey: clause.claimKey,
                choice: NEW_PROPERTY_CHOICE,
                confidence: 1.0,
              };
            }
            const text = clause.text ?? "";
            const proposedProp = clause.proposedPropertyKey ?? "";
            const propNorm = kibiNormalizeKey(proposedProp);
            const qDim = inferPropertyDimension(text, clause.valueDimension);
            const uTxt = `${humanizeSubjectKey(proposedProp)} | ${text}`.trim();
            const u = backbone.encode64(uTxt);

            const topCands = clause.candidates.slice(0, 8);
            const scores: number[] = [];
            for (const cand of topCands) {
              const cDim = inferPropertyDimension(
                cand.sampleText ?? "",
                cand.valueDimension,
              );
              if (dimensionsIncompatible(qDim, cDim)) {
                scores.push(0.0);
                continue;
              }
              if (propNorm && propNorm === kibiNormalizeKey(cand.propertyKey)) {
                scores.push(1.0);
                continue;
              }
              const sampleTxt =
                cand.sampleText || humanizeSubjectKey(cand.propertyKey);
              const vTxt =
                `${humanizeSubjectKey(cand.propertyKey)} | ${sampleTxt}`.trim();
              const v = backbone.encode64(vTxt);
              const pFeats = extractPairFeatures(uTxt, vTxt, 0.0);
              const inp = pairInteraction(u, v, pFeats);
              const h = geluTanhInPlace(linearForward(inp, pFc1));
              const logit = linearForward(h, pFc2)[0] as number;
              const prob = sigmoid(
                logit / Math.max(cal.property_temp ?? 1.0, 1e-3),
              );
              scores.push(prob);
            }

            let bestIdx = 0;
            for (let i = 1; i < scores.length; i++) {
              if ((scores[i] as number) > (scores[bestIdx] as number))
                bestIdx = i;
            }
            const bestProb = scores[bestIdx] as number;
            let secondProb = 0.0;
            for (let i = 0; i < scores.length; i++) {
              if (i !== bestIdx && (scores[i] as number) > secondProb)
                secondProb = scores[i] as number;
            }
            const minProb = cal.property_reuse_threshold ?? 0.5;
            const marginFloor = cal.property_margin_floor ?? 1.0;
            const marginDelta = cal.property_margin_delta ?? 1.0;
            const reuse =
              bestProb >= minProb ||
              (bestProb >= marginFloor && bestProb - secondProb >= marginDelta);

            if (!reuse) {
              return {
                claimKey: clause.claimKey,
                choice: NEW_PROPERTY_CHOICE,
                confidence: 1.0 - bestProb,
              };
            }
            return {
              claimKey: clause.claimKey,
              choice: topCands[bestIdx]?.propertyKey ?? NEW_PROPERTY_CHOICE,
              confidence: bestProb,
            };
          },
        );
        return { decisions };
      },
    };
  }

  let ontologyPack: OntologyPackV1 | undefined;
  if (
    ontologyCatalog &&
    ontologyProtos &&
    ontologyFc1 &&
    ontologyFc2 &&
    slotFc1 &&
    slotFc2
  ) {
    const oProtos = ontologyProtos;
    const oFc1 = ontologyFc1;
    const oFc2 = ontologyFc2;
    const sFc1 = slotFc1;
    const sFc2 = slotFc2;
    const catalogSchemas = ontologyCatalog.schemas;
    const closedVocabs = ontologyCatalog.closedVocabularies;

    const sdkSchemas: readonly PredicateSchemaDefinition[] = catalogSchemas.map(
      (s) => ({
        schemaId: s.schemaId,
        predicateName: s.predicateName,
        argumentNames: [...s.argumentNames],
        argumentTypes: [...s.argumentTypes],
        ...(s.description ? { description: s.description } : {}),
        ...(s.aliases && s.aliases.length > 0
          ? { aliases: [...s.aliases] }
          : {}),
      }),
    );

    function scoreSlotPair(
      slotVec: Float64Array,
      candVec: Float64Array,
    ): number {
      const inp = pairVectorOnly(slotVec, candVec);
      const h = geluTanhInPlace(linearForward(inp, sFc1));
      return linearForward(h, sFc2)[0] as number;
    }

    ontologyPack = {
      id: "local-ontology-pack",
      schemas() {
        return sdkSchemas;
      },
      match(ctx): readonly OntologyMatchCandidate[] {
        const nSchemas = catalogSchemas.length;
        const statement = ctx.statement;
        const emb = backbone.encode64(statement);
        const sFeats = extractSingleFeatures(statement, [], ctx.normative);
        const protoSims = linearForward(emb, oProtos);
        const ontIn = concat64(emb, sFeats, protoSims);
        const ontH = geluTanhInPlace(linearForward(ontIn, oFc1));
        const ontOut = linearForward(ontH, oFc2);

        const ontTemp = Math.max(cal.ontology_temp ?? 1.0, 1e-3);
        const classLogits = Float64Array.from(
          { length: nSchemas + 1 },
          (_, i) => (ontOut[i] as number) / ontTemp,
        );
        const classProbs = softmax(classLogits);

        let bestIdx = 0;
        for (let i = 1; i < nSchemas; i++) {
          if ((classProbs[i] as number) > (classProbs[bestIdx] as number))
            bestIdx = i;
        }
        const bestProb = classProbs[bestIdx] as number;
        const noneProb = classProbs[nSchemas] as number;
        const ontThresh = cal.ontology_threshold ?? 0.45;
        if (noneProb >= bestProb || bestProb < ontThresh) {
          return [];
        }

        const polTemp = Math.max(cal.polarity_temp ?? 1.0, 1e-3);
        const denyProb = sigmoid((ontOut[nSchemas + 1] as number) / polTemp);
        const polarity =
          denyProb >= (cal.polarity_deny_threshold ?? 0.5) ? "deny" : "assert";

        const schema = catalogSchemas[bestIdx] as OntologySchemaCatalogEntry;
        const arity = schema.argumentNames.length;
        const boundArgs: Array<string | undefined> = new Array(arity).fill(
          undefined,
        );

        const quantities = extractQuantities(statement);
        let numCursor = 0;
        const spans = extractCandidateSpans(statement);
        const spanVecs = spans.map(([cleanSp, cue], idx) =>
          backbone.encode64(
            formatContextualSpan(cleanSp, cue, idx, spans.length),
          ),
        );

        const stmtWords = Array.from(
          statement.toLowerCase().matchAll(/[a-z0-9]+/g),
          (m) => m[0],
        );
        const stmtWordSet = new Set(stmtWords);
        const stmtLex = new Set<string>(stmtWords);
        for (let i = 0; i < stmtWords.length - 1; i++) {
          stmtLex.add(`${stmtWords[i]}_${stmtWords[i + 1]}`);
          stmtLex.add(`${stmtWords[i]}-${stmtWords[i + 1]}`);
        }

        const openSlots: number[] = [];
        for (let slotIdx = 0; slotIdx < arity; slotIdx++) {
          const argName = schema.argumentNames[slotIdx] ?? "";
          const argType = schema.argumentTypes[slotIdx] ?? "";
          const closedSpec = resolveClosedSlotSpec(
            schema,
            slotIdx,
            closedVocabs,
          );

          if (closedSpec !== null) {
            const { constants, aliases } = closedSpec;
            let picked: string | undefined;
            if (argType === "operator" || argName === "operator") {
              const [opDir, opStrict] = detectOperatorDirection(statement);
              let candOp: string;
              if (opDir === -1) candOp = opStrict ? "lt" : "lte";
              else if (opDir === 1) candOp = opStrict ? "gt" : "gte";
              else {
                const hasNeg = [
                  "not",
                  "never",
                  "unequal",
                  "differ",
                  "different",
                ].some((w) => stmtWordSet.has(w));
                candOp = hasNeg ? "neq" : "eq";
              }
              if (constants.includes(candOp)) picked = candOp;
            }

            if (picked === undefined) {
              const matchedConsts: string[] = [];
              for (const c of constants) {
                const cLow = c.toLowerCase();
                if (stmtLex.has(cLow) || stmtLex.has(cLow.replace(/-/g, "_"))) {
                  if (!matchedConsts.includes(c)) matchedConsts.push(c);
                }
              }
              for (const [al, canon] of Object.entries(aliases)) {
                if (
                  constants.includes(canon) &&
                  (stmtLex.has(al) || stmtLex.has(al.replace(/\s+/g, "_")))
                ) {
                  if (!matchedConsts.includes(canon)) matchedConsts.push(canon);
                }
              }
              if (matchedConsts.length === 1) picked = matchedConsts[0];
            }

            if (picked === undefined) {
              const sVec = backbone.encode64(
                `${statement}\n${slotPromptText(schema, slotIdx)}`,
              );
              let bestCIdx = 0;
              let bestCScore = Number.NEGATIVE_INFINITY;
              for (let cIdx = 0; cIdx < constants.length; cIdx++) {
                const c = constants[cIdx] as string;
                const cAliases = Object.entries(aliases)
                  .filter(([, v]) => v === c)
                  .map(([k]) => k)
                  .sort()
                  .join(" ");
                const cVec = backbone.encode64(
                  `${argName} ${c} ${cAliases}`.trim(),
                );
                const sc = scoreSlotPair(sVec, cVec);
                if (sc > bestCScore) {
                  bestCScore = sc;
                  bestCIdx = cIdx;
                }
              }
              picked = constants[bestCIdx] as string;
            }

            boundArgs[slotIdx] = picked;
            continue;
          }

          if (argType === "boolean") {
            const sVec = backbone.encode64(
              `${statement}\n${slotPromptText(schema, slotIdx)}`,
            );
            const tVec = backbone.encode64(
              "true enabled active allowed required unsaved present",
            );
            const fVec = backbone.encode64(
              "false disabled inactive forbidden read_only clean absent",
            );
            boundArgs[slotIdx] =
              scoreSlotPair(sVec, tVec) >= scoreSlotPair(sVec, fVec)
                ? "true"
                : "false";
            continue;
          }

          if (argType === "number") {
            const q = quantities[numCursor];
            if (q) {
              boundArgs[slotIdx] = formatQuantityNumber(q.rawValue);
              numCursor++;
            } else {
              boundArgs[slotIdx] = "1";
            }
            continue;
          }

          if (argType === "unit") {
            const qIdx = Math.max(0, numCursor - 1);
            const ru = quantities[qIdx]?.rawUnit;
            if (ru) {
              boundArgs[slotIdx] =
                ru === "%" ? "percent" : kibiNormalizeKey(ru) || "units";
              continue;
            }
          }

          openSlots.push(slotIdx);
        }

        if (openSlots.length > 0) {
          const pairTable: Array<{
            sc: number;
            slotIdx: number;
            spIdx: number;
          }> = [];
          for (const slotIdx of openSlots) {
            const sVec = backbone.encode64(slotPromptText(schema, slotIdx));
            for (let spIdx = 0; spIdx < spanVecs.length; spIdx++) {
              pairTable.push({
                sc: scoreSlotPair(sVec, spanVecs[spIdx] as Float64Array),
                slotIdx,
                spIdx,
              });
            }
          }
          pairTable.sort((a, b) => {
            if (b.sc !== a.sc) return b.sc - a.sc;
            if (a.slotIdx !== b.slotIdx) return a.slotIdx - b.slotIdx;
            return a.spIdx - b.spIdx;
          });

          const assignedSlots = new Set<number>();
          const usedSpans = new Set<number>();
          const dottedSubj = schemaUsesDottedSubject(schema);

          for (const entry of pairTable) {
            if (assignedSlots.has(entry.slotIdx)) continue;
            if (usedSpans.has(entry.spIdx) && usedSpans.size < spans.length)
              continue;
            assignedSlots.add(entry.slotIdx);
            usedSpans.add(entry.spIdx);
            const cleanSp = spans[entry.spIdx]?.[0] ?? "";
            const argName = schema.argumentNames[entry.slotIdx] ?? "";
            const normVal =
              entry.slotIdx === 0 && argName === "subject" && dottedSubj
                ? kibiNormalizeSubjectKey(cleanSp)
                : kibiNormalizeKey(cleanSp);
            boundArgs[entry.slotIdx] =
              normVal || kibiNormalizeKey(argName) || "value";
          }

          for (const slotIdx of openSlots) {
            if (boundArgs[slotIdx] === undefined) {
              const argName = schema.argumentNames[slotIdx] ?? "";
              const cleanSp =
                spans[Math.min(slotIdx, spans.length - 1)]?.[0] ?? "";
              boundArgs[slotIdx] =
                kibiNormalizeKey(cleanSp) ||
                kibiNormalizeKey(argName) ||
                "value";
            }
          }
        }

        const finalArgs = boundArgs.map((a) => (a?.trim() ? a : "value"));
        return [
          {
            schemaId: schema.schemaId,
            predicateName: schema.predicateName,
            arguments: finalArgs,
            polarity,
            confidence: bestProb,
            evidence: statement.trim(),
            rationale: schema.description ?? schema.predicateName,
          },
        ];
      },
    };
  }

  const plugin = defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id: "kibi-plugin-local-semantic",
    version: "0.1.0",
    permissions: { network: false, metered: false, secrets: [] },
    capabilities: {
      semanticClassifier,
      vocabularyAlignment,
      ...(propertyAlignment ? { propertyAlignment } : {}),
      ...(ontologyPack ? { ontologyPack } : {}),
    },
  });

  return {
    modelLabel,
    backbone,
    header,
    semanticClassifier,
    vocabularyAlignment,
    ...(propertyAlignment ? { propertyAlignment } : {}),
    ...(ontologyPack ? { ontologyPack } : {}),
    plugin,
    scoreClaimPairDetailed,
  };
}

export function verifyBundleIntegrityAndParity(bundleDir: string): {
  filesVerified: number;
  kshmCasesVerified: number;
  klsmCasesVerified: number;
  maxFloatDiff: number;
} {
  const integrityPath = path.join(bundleDir, "integrity.json");
  if (!existsSync(integrityPath)) {
    throw new Error(`Missing integrity.json in ${bundleDir}`);
  }
  const integrity = JSON.parse(readFileSync(integrityPath, "utf8")) as {
    files: Record<string, { sha256: string; bytes: number }>;
  };
  let filesVerified = 0;
  for (const [rel, meta] of Object.entries(integrity.files)) {
    const target = path.join(bundleDir, rel);
    const bytes = readFileSync(target);
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (bytes.byteLength !== meta.bytes || sha !== meta.sha256) {
      throw new Error(
        `Integrity mismatch for ${rel}: expected ${meta.sha256}, got ${sha}`,
      );
    }
    filesVerified++;
  }

  let kshmCasesVerified = 0;
  let klsmCasesVerified = 0;
  let maxFloatDiff = 0;

  const kshmParityPath = path.join(bundleDir, "parity-kshm.json");
  if (existsSync(kshmParityPath)) {
    const model = loadKshmFromDirectory(bundleDir);
    const fixture = JSON.parse(readFileSync(kshmParityPath, "utf8")) as {
      cases: Array<{ text: string; tokenIds: number[]; vector: number[] }>;
    };
    for (const item of fixture.cases) {
      const ids = model.tokenizer.encode(item.text);
      if (JSON.stringify(ids) !== JSON.stringify(item.tokenIds)) {
        throw new Error(
          `Tokenizer parity mismatch on ${JSON.stringify(item.text)}: TS=${JSON.stringify(ids)} vs PY=${JSON.stringify(item.tokenIds)}`,
        );
      }
      const vec = model.encode(item.text);
      for (let i = 0; i < vec.length; i++) {
        const diff = Math.abs((vec[i] as number) - (item.vector[i] as number));
        if (diff > maxFloatDiff) maxFloatDiff = diff;
        if (diff > 1e-5) {
          throw new Error(
            `KSHM vector drift ${diff} at dim ${i} for ${JSON.stringify(item.text)}`,
          );
        }
      }
      kshmCasesVerified++;
    }
  }

  const klsmParityPath = path.join(bundleDir, "parity-klsm.json");
  if (existsSync(klsmParityPath)) {
    const engine = loadKlsmBundle(bundleDir);
    const fixture = JSON.parse(readFileSync(klsmParityPath, "utf8")) as {
      cases: Array<{
        task: string;
        input: Record<string, unknown>;
        expected: Record<string, unknown>;
      }>;
    };
    for (const item of fixture.cases) {
      if (item.task === "classify") {
        const inp = item.input as {
          statement: string;
          normative?: boolean;
          signals?: string[];
        };
        const res = engine.semanticClassifier.classify({
          propositions: [
            {
              claimKey: "p1",
              statement: inp.statement,
              ...(inp.normative !== undefined
                ? { normative: inp.normative }
                : {}),
              ...(inp.signals
                ? {
                    signals: inp.signals.map((kind) => ({
                      kind: kind as never,
                    })),
                  }
                : {}),
            },
          ],
        }) as { decisions: SemanticClassificationDecision[] };
        const dec = res.decisions[0] as NonNullable<
          (typeof res.decisions)[number]
        >;
        const exp = item.expected as {
          lane: string;
          confidence: number;
          ambiguity: { ambiguous: boolean; confidence: number };
          structuralFeatures: number[];
        };
        const tsStruct = extractSingleFeatures(
          inp.statement,
          inp.signals ?? [],
          inp.normative,
        );
        for (let i = 0; i < tsStruct.length; i++) {
          const d = Math.abs(
            (tsStruct[i] as number) - (exp.structuralFeatures[i] as number),
          );
          if (d > maxFloatDiff) maxFloatDiff = d;
          if (d > 1e-5)
            throw new Error(`Single structural feature ${i} drift: ${d}`);
        }
        const cDiff = Math.abs(dec.confidence - exp.confidence);
        if (cDiff > maxFloatDiff) maxFloatDiff = cDiff;
        if (dec.lane !== exp.lane || cDiff > 1e-5) {
          throw new Error(
            `KLSM classify mismatch: TS=${JSON.stringify(dec)} vs PY=${JSON.stringify(exp)}`,
          );
        }
      } else if (item.task === "compare_claims") {
        const inp = item.input as { left: string; right: string };
        const res = engine.scoreClaimPairDetailed(inp.left, inp.right);
        const exp = item.expected as {
          sameObligation: boolean;
          probability: number;
          confidence: number;
          hardConflictVeto: boolean;
        };
        const pDiff = Math.abs(res.probability - exp.probability);
        if (pDiff > maxFloatDiff) maxFloatDiff = pDiff;
        if (
          res.sameObligation !== exp.sameObligation ||
          res.hardConflictVeto !== exp.hardConflictVeto ||
          pDiff > 1e-5
        ) {
          throw new Error(
            `KLSM compare_claims mismatch: TS=${JSON.stringify(res)} vs PY=${JSON.stringify(exp)}`,
          );
        }
      } else if (item.task === "rank_subjects") {
        const inp = item.input as {
          text: string;
          proposedSubjectKey?: string;
          candidates: Array<{
            subjectKey: string;
            score: number;
            title?: string;
            requirementTitles?: string[];
          }>;
        };
        const res = engine.vocabularyAlignment.rankSubjects({
          clauses: [{ claimKey: "c1", ...inp }],
        }) as unknown as {
          decisions: Array<{ choice: string; confidence: number }>;
        };
        const dec = res.decisions[0] as NonNullable<
          (typeof res.decisions)[number]
        >;
        const exp = item.expected as { choice: string; confidence: number };
        const cDiff = Math.abs(dec.confidence - exp.confidence);
        if (cDiff > maxFloatDiff) maxFloatDiff = cDiff;
        if (dec.choice !== exp.choice || cDiff > 1e-5) {
          throw new Error(
            `KLSM rank_subjects mismatch: TS=${JSON.stringify(dec)} vs PY=${JSON.stringify(exp)}`,
          );
        }
      } else if (item.task === "rank_properties") {
        if (!engine.propertyAlignment) {
          throw new Error("Expected propertyAlignment on KLSM v3 engine");
        }
        const inp = item.input as Omit<PropertyRankingClause, "claimKey">;
        const res = engine.propertyAlignment.rankProperties({
          clauses: [{ claimKey: "prop1", ...inp }],
        }) as unknown as {
          decisions: Array<{ choice: string; confidence: number }>;
        };
        const dec = res.decisions[0] as NonNullable<
          (typeof res.decisions)[number]
        >;
        const exp = item.expected as { choice: string; confidence: number };
        const cDiff = Math.abs(dec.confidence - exp.confidence);
        if (cDiff > maxFloatDiff) maxFloatDiff = cDiff;
        if (dec.choice !== exp.choice || cDiff > 1e-5) {
          throw new Error(
            `KLSM rank_properties mismatch: TS=${JSON.stringify(dec)} vs PY=${JSON.stringify(exp)}`,
          );
        }
      } else if (item.task === "ontology_match") {
        if (!engine.ontologyPack) {
          throw new Error("Expected ontologyPack on KLSM v3 engine");
        }
        const inp = item.input as { statement: string; normative?: boolean };
        const cands = engine.ontologyPack.match({
          claimKey: "ont1",
          statement: inp.statement,
          ...(inp.normative !== undefined ? { normative: inp.normative } : {}),
        });
        const exp = item.expected as { candidates: OntologyMatchCandidate[] };
        if (cands.length !== exp.candidates.length) {
          throw new Error(
            `KLSM ontology_match count mismatch: TS=${JSON.stringify(cands)} vs PY=${JSON.stringify(exp.candidates)}`,
          );
        }
        for (let i = 0; i < cands.length; i++) {
          const tc = cands[i] as OntologyMatchCandidate;
          const ec = exp.candidates[i] as OntologyMatchCandidate;
          const cDiff = Math.abs(tc.confidence - ec.confidence);
          if (cDiff > maxFloatDiff) maxFloatDiff = cDiff;
          if (
            tc.schemaId !== ec.schemaId ||
            tc.predicateName !== ec.predicateName ||
            tc.polarity !== ec.polarity ||
            JSON.stringify(tc.arguments) !== JSON.stringify(ec.arguments) ||
            cDiff > 1e-5
          ) {
            throw new Error(
              `KLSM ontology_match mismatch: TS=${JSON.stringify(tc)} vs PY=${JSON.stringify(ec)}`,
            );
          }
        }
      }
      klsmCasesVerified++;
    }
  }

  return { filesVerified, kshmCasesVerified, klsmCasesVerified, maxFloatDiff };
}
