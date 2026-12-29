/**
 * Deterministic structural feature extraction shared bit-for-bit with Python (kibi_colab/structural_features.py).
 * Zero runtime dependencies.
 */

export const SINGLE_STRUCT_DIM = 24 as const;
export const PAIR_STRUCT_DIM = 32 as const;

const SEMANTIC_SIGNAL_KINDS_ORDER = [
  "normative_modal",
  "numeric_cardinality",
  "numeric_threshold",
  "conditional",
  "permission",
  "state_or_default",
] as const;

type UnitSpec = readonly [
  dimension: "bits" | "seconds" | "percent" | "scalar",
  multiplier: number,
];

const CASE_SENSITIVE_DATA_UNITS: Readonly<Record<string, UnitSpec>> = {
  B: ["bits", 8.0],
  b: ["bits", 1.0],
  KB: ["bits", 8.0 * 1_000.0],
  kB: ["bits", 8.0 * 1_000.0],
  Kb: ["bits", 1_000.0],
  kb: ["bits", 1_000.0],
  KiB: ["bits", 8.0 * 1024.0],
  Kib: ["bits", 1024.0],
  MB: ["bits", 8.0 * 1_000_000.0],
  Mb: ["bits", 1_000_000.0],
  mb: ["bits", 1_000_000.0],
  MiB: ["bits", 8.0 * 1024.0 * 1024.0],
  Mib: ["bits", 1024.0 * 1024.0],
  GB: ["bits", 8.0 * 1_000_000_000.0],
  Gb: ["bits", 1_000_000_000.0],
  gb: ["bits", 1_000_000_000.0],
  GiB: ["bits", 8.0 * 1024.0 ** 3],
  Gib: ["bits", 1024.0 ** 3],
  TB: ["bits", 8.0 * 1_000_000_000_000.0],
  Tb: ["bits", 1_000_000_000_000.0],
  TiB: ["bits", 8.0 * 1024.0 ** 4],
};

const LOWER_UNITS: Readonly<Record<string, UnitSpec>> = {
  byte: ["bits", 8.0],
  bytes: ["bits", 8.0],
  bit: ["bits", 1.0],
  bits: ["bits", 1.0],
  kilobyte: ["bits", 8.0 * 1_000.0],
  kilobytes: ["bits", 8.0 * 1_000.0],
  kilobit: ["bits", 1_000.0],
  kilobits: ["bits", 1_000.0],
  megabyte: ["bits", 8.0 * 1_000_000.0],
  megabytes: ["bits", 8.0 * 1_000_000.0],
  megabit: ["bits", 1_000_000.0],
  megabits: ["bits", 1_000_000.0],
  gigabyte: ["bits", 8.0 * 1_000_000_000.0],
  gigabytes: ["bits", 8.0 * 1_000_000_000.0],
  gigabit: ["bits", 1_000_000_000.0],
  gigabits: ["bits", 1_000_000_000.0],
  ns: ["seconds", 1e-9],
  nanosecond: ["seconds", 1e-9],
  nanoseconds: ["seconds", 1e-9],
  us: ["seconds", 1e-6],
  microsecond: ["seconds", 1e-6],
  microseconds: ["seconds", 1e-6],
  ms: ["seconds", 1e-3],
  millisecond: ["seconds", 1e-3],
  milliseconds: ["seconds", 1e-3],
  s: ["seconds", 1.0],
  sec: ["seconds", 1.0],
  secs: ["seconds", 1.0],
  second: ["seconds", 1.0],
  seconds: ["seconds", 1.0],
  m: ["seconds", 60.0],
  min: ["seconds", 60.0],
  mins: ["seconds", 60.0],
  minute: ["seconds", 60.0],
  minutes: ["seconds", 60.0],
  h: ["seconds", 3600.0],
  hr: ["seconds", 3600.0],
  hrs: ["seconds", 3600.0],
  hour: ["seconds", 3600.0],
  hours: ["seconds", 3600.0],
  d: ["seconds", 86400.0],
  day: ["seconds", 86400.0],
  days: ["seconds", 86400.0],
  "%": ["percent", 1.0],
  percent: ["percent", 1.0],
  percentage: ["percent", 1.0],
};

const NUMBER_UNIT_RE =
  /(?<![A-Za-z0-9_])([+-]?(?:\d+(?:_\d+)*)(?:\.\d+)?)\s*(%|GiB|Gib|MiB|Mib|KiB|Kib|TiB|TB|Tb|GB|Gb|gb|MB|Mb|mb|KB|kB|Kb|kb|[A-Za-z]+)?(?![A-Za-z0-9_])/g;
const WORD_TOKEN_RE = /[a-z0-9]+/g;
const IDENT_SPLIT_RE = /[._/\-\s]+/;
const CAMEL_RE = /([a-z0-9])([A-Z])/g;

const MODAL_POS = new Set([
  "must",
  "shall",
  "required",
  "requires",
  "mandatory",
  "always",
  "only",
  "enforce",
]);
const MODAL_SOFT = new Set([
  "should",
  "recommended",
  "prefer",
  "ideally",
  "may",
  "optional",
  "can",
]);
const NEGATION = new Set([
  "not",
  "never",
  "no",
  "none",
  "neither",
  "forbid",
  "forbidden",
  "prohibit",
  "prohibited",
  "deny",
  "denied",
  "reject",
  "rejected",
  "disallow",
  "disallowed",
  "without",
]);
const CONDITIONAL = new Set([
  "when",
  "whenever",
  "if",
  "unless",
  "until",
  "after",
  "before",
  "while",
  "where",
]);
const PERMISSION = new Set([
  "allow",
  "allowed",
  "permit",
  "permitted",
  "deny",
  "denied",
  "grant",
  "role",
  "admin",
  "owner",
  "access",
]);
const VAGUE = new Set([
  "fast",
  "quickly",
  "soon",
  "reliable",
  "clean",
  "intuitive",
  "easy",
  "scalable",
  "modern",
  "flexible",
  "good",
]);

const UPPER_BOUND_PHRASES = [
  "<=",
  "at most",
  "no more than",
  "not exceed",
  "must not exceed",
  "shall not exceed",
  "maximum",
  "max ",
  "up to",
  "capped at",
  "ceiling",
  "less than or equal",
  "fewer than or equal",
  "under ",
  "below ",
  "within ",
];
const STRICT_LT_PHRASES = ["less than ", "fewer than ", "smaller than ", " < "];
const LOWER_BOUND_PHRASES = [
  ">=",
  "at least",
  "no less than",
  "no fewer than",
  "minimum",
  "min ",
  "greater than or equal",
  "more than or equal",
  "floor",
];
const STRICT_GT_PHRASES = [
  "greater than ",
  "more than ",
  "exceeds ",
  "above ",
  "over ",
  " > ",
];
const EXACT_PHRASES = ["==", "equals ", "equal to ", "exactly "];

interface Quantity {
  readonly dimension: "bits" | "seconds" | "percent" | "scalar";
  readonly canonicalValue: number;
  readonly rawValue: number;
  readonly rawUnit: string;
}

export function extractQuantities(text: string): Quantity[] {
  const quantities: Quantity[] = [];
  for (const match of text.matchAll(NUMBER_UNIT_RE)) {
    const rawNum = (match[1] ?? "").replace(/_/g, "");
    const rawUnit = match[2] ?? "";
    const val = Number(rawNum);
    if (!Number.isFinite(val)) continue;
    // The word after a number is the text's own, "constructor" among them.
    const cs = Object.hasOwn(CASE_SENSITIVE_DATA_UNITS, rawUnit)
      ? CASE_SENSITIVE_DATA_UNITS[rawUnit]
      : undefined;
    if (cs) {
      quantities.push({
        dimension: cs[0],
        canonicalValue: val * cs[1],
        rawValue: val,
        rawUnit,
      });
      continue;
    }
    const word = rawUnit.toLowerCase();
    const lower = Object.hasOwn(LOWER_UNITS, word)
      ? LOWER_UNITS[word]
      : undefined;
    if (lower) {
      quantities.push({
        dimension: lower[0],
        canonicalValue: val * lower[1],
        rawValue: val,
        rawUnit,
      });
      continue;
    }
    quantities.push({
      dimension: "scalar",
      canonicalValue: val,
      rawValue: val,
      rawUnit: "",
    });
  }
  return quantities;
}

export function detectOperatorDirection(
  text: string,
): readonly [direction: number, isStrict: boolean] {
  const padded = ` ${text.toLowerCase()} `;
  for (const phrase of UPPER_BOUND_PHRASES)
    if (padded.includes(phrase)) return [-1, false];
  for (const phrase of LOWER_BOUND_PHRASES)
    if (padded.includes(phrase)) return [1, false];
  for (const phrase of STRICT_LT_PHRASES)
    if (padded.includes(phrase)) return [-1, true];
  for (const phrase of STRICT_GT_PHRASES)
    if (padded.includes(phrase)) return [1, true];
  for (const phrase of EXACT_PHRASES)
    if (padded.includes(phrase)) return [0, false];
  return [0, false];
}

function wordTokens(text: string): string[] {
  return Array.from(text.toLowerCase().matchAll(WORD_TOKEN_RE), (m) => m[0]);
}

function identifierSegments(text: string): Set<string> {
  const expanded = text.replace(CAMEL_RE, "$1 $2").toLowerCase();
  const parts = expanded.split(IDENT_SPLIT_RE);
  const out = new Set<string>();
  for (const part of parts) {
    for (const tok of wordTokens(part)) {
      if (tok.length >= 2 && !/^\d+$/.test(tok)) out.add(tok);
    }
  }
  return out;
}

function charTrigrams(text: string): Set<string> {
  const norm = wordTokens(text).join(" ");
  if (!norm) return new Set();
  if (norm.length < 3) return new Set([norm]);
  const out = new Set<string>();
  for (let i = 0; i <= norm.length - 3; i++) out.add(norm.slice(i, i + 3));
  return out;
}

function setIntersectionSize<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  let count = 0;
  for (const item of a) if (b.has(item)) count++;
  return count;
}

function setUnionSize<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  return a.size + b.size - setIntersectionSize(a, b);
}

export function extractSingleFeatures(
  statement: string,
  signalKinds: readonly string[] = [],
  normative?: boolean,
): Float64Array {
  const tokens = wordTokens(statement);
  const tokenSet = new Set(tokens);
  const quantities = extractQuantities(statement);
  const [opDir, opStrict] = detectOperatorDirection(statement);
  const sigSet = new Set(signalKinds);

  let hasPosModal = false;
  let hasSoftModal = false;
  let hasNegation = false;
  let hasConditional = false;
  let hasPermission = false;
  for (const t of tokenSet) {
    if (MODAL_POS.has(t)) hasPosModal = true;
    if (MODAL_SOFT.has(t)) hasSoftModal = true;
    if (NEGATION.has(t)) hasNegation = true;
    if (CONDITIONAL.has(t)) hasConditional = true;
    if (PERMISSION.has(t)) hasPermission = true;
  }
  let vagueCount = 0;
  let clauseConjunctions = 0;
  for (const t of tokens) {
    if (VAGUE.has(t)) vagueCount++;
    if (t === "and" || t === "or" || t === "also" || t === "while")
      clauseConjunctions++;
  }

  let firstLogMag = 0.0;
  if (quantities[0]) {
    const cv = quantities[0].canonicalValue;
    const sign = cv < 0 || Object.is(cv, -0) ? -1.0 : 1.0;
    firstLogMag = (sign * Math.log10(Math.abs(cv) + 1.0)) / 15.0;
  }

  const out = new Float64Array(SINGLE_STRUCT_DIM);
  out[0] = Math.min(tokens.length / 40.0, 2.0);
  out[1] = hasPosModal ? 1.0 : 0.0;
  out[2] = hasSoftModal ? 1.0 : 0.0;
  out[3] = hasNegation ? 1.0 : 0.0;
  out[4] = hasConditional ? 1.0 : 0.0;
  out[5] = hasPermission ? 1.0 : 0.0;
  out[6] = Math.min(vagueCount / 2.0, 1.0);
  out[7] = Math.min(clauseConjunctions / 3.0, 1.0);
  out[8] = Math.min(quantities.length / 3.0, 1.0);
  out[9] = quantities.some((q) => q.dimension === "bits") ? 1.0 : 0.0;
  out[10] = quantities.some((q) => q.dimension === "seconds") ? 1.0 : 0.0;
  out[11] = quantities.some((q) => q.dimension === "percent") ? 1.0 : 0.0;
  out[12] = quantities.some((q) => q.dimension === "scalar") ? 1.0 : 0.0;
  out[13] = opDir;
  out[14] = opStrict ? 1.0 : 0.0;
  out[15] = Math.max(-1.0, Math.min(1.0, firstLogMag));
  out[16] = normative === true ? 1.0 : normative === false ? -1.0 : 0.0;
  out[17] = statement.includes("?") ? 1.0 : 0.0;
  for (let i = 0; i < SEMANTIC_SIGNAL_KINDS_ORDER.length; i++) {
    out[18 + i] = sigSet.has(SEMANTIC_SIGNAL_KINDS_ORDER[i] as string)
      ? 1.0
      : 0.0;
  }
  return out;
}

function quantitiesMatch(
  leftQs: readonly Quantity[],
  rightQs: readonly Quantity[],
): readonly [
  exactMatch: boolean,
  valueConflict: boolean,
  dimConflict: boolean,
  logRatio: number,
] {
  if (leftQs.length === 0 || rightQs.length === 0)
    return [false, false, false, 0.0];
  const lq = leftQs[0];
  const rq = rightQs[0];
  if (!lq || !rq) return [false, false, false, 0.0];
  if (lq.dimension !== rq.dimension) return [false, true, true, 1.0];
  const denom = Math.max(
    Math.abs(lq.canonicalValue),
    Math.abs(rq.canonicalValue),
    1e-12,
  );
  const relDiff = Math.abs(lq.canonicalValue - rq.canonicalValue) / denom;
  const logRatio = Math.abs(
    Math.log10(
      (Math.abs(lq.canonicalValue) + 1e-9) /
        (Math.abs(rq.canonicalValue) + 1e-9),
    ),
  );
  if (relDiff <= 1e-5) return [true, false, false, 0.0];
  return [false, true, false, Math.min(logRatio / 6.0, 1.0)];
}

export function extractPairFeatures(
  leftText: string,
  rightText: string,
  builtinScore = 0.0,
): Float64Array {
  const lTokens = wordTokens(leftText);
  const rTokens = wordTokens(rightText);
  const lSet = new Set(lTokens);
  const rSet = new Set(rTokens);
  const unionLen = setUnionSize(lSet, rSet);
  const tokenJaccard =
    unionLen > 0 ? setIntersectionSize(lSet, rSet) / unionLen : 0.0;

  const lSegs = identifierSegments(leftText);
  const rSegs = identifierSegments(rightText);
  const segInter = setIntersectionSize(lSegs, rSegs);
  const segUnion = setUnionSize(lSegs, rSegs);
  const segJaccard = segUnion > 0 ? segInter / segUnion : 0.0;
  const segContainment =
    lSegs.size > 0 && rSegs.size > 0
      ? segInter / Math.max(Math.min(lSegs.size, rSegs.size), 1)
      : 0.0;

  const lTri = charTrigrams(leftText);
  const rTri = charTrigrams(rightText);
  const triDenom = lTri.size + rTri.size;
  const trigramDice =
    triDenom > 0 ? (2.0 * setIntersectionSize(lTri, rTri)) / triDenom : 0.0;

  const lQs = extractQuantities(leftText);
  const rQs = extractQuantities(rightText);
  const bothHaveQ = lQs.length > 0 && rQs.length > 0;
  const oneHasQ = lQs.length > 0 !== rQs.length > 0;
  const [qMatch, qConflict, dimConflict, qLogRatio] = quantitiesMatch(lQs, rQs);
  const sameUnitDiffCase =
    bothHaveQ &&
    lQs[0]?.rawUnit !== rQs[0]?.rawUnit &&
    lQs[0]?.rawUnit.toLowerCase() === rQs[0]?.rawUnit.toLowerCase() &&
    qConflict;

  const [lDir, lStrict] = detectOperatorDirection(leftText);
  const [rDir, rStrict] = detectOperatorDirection(rightText);
  const dirSame = lDir === rDir && lDir !== 0;
  const dirConflict = lDir !== rDir && lDir !== 0 && rDir !== 0;
  const strictConflict = lDir === rDir && lDir !== 0 && lStrict !== rStrict;

  let lNeg = false;
  let rNeg = false;
  let lCond = false;
  let rCond = false;
  let lPerm = false;
  let rPerm = false;
  for (const t of lSet) {
    if (NEGATION.has(t)) lNeg = true;
    if (CONDITIONAL.has(t)) lCond = true;
    if (PERMISSION.has(t)) lPerm = true;
  }
  for (const t of rSet) {
    if (NEGATION.has(t)) rNeg = true;
    if (CONDITIONAL.has(t)) rCond = true;
    if (PERMISSION.has(t)) rPerm = true;
  }
  const negConflict = lNeg !== rNeg;
  const lenRatio =
    Math.min(lTokens.length, rTokens.length) /
    Math.max(lTokens.length, rTokens.length, 1);

  const out = new Float64Array(PAIR_STRUCT_DIM);
  out[0] = tokenJaccard;
  out[1] = segJaccard;
  out[2] = segContainment;
  out[3] = trigramDice;
  out[4] = builtinScore;
  out[5] = lenRatio;
  out[6] = bothHaveQ ? 1.0 : 0.0;
  out[7] = oneHasQ ? 1.0 : 0.0;
  out[8] = qMatch ? 1.0 : 0.0;
  out[9] = qConflict ? 1.0 : 0.0;
  out[10] = dimConflict ? 1.0 : 0.0;
  out[11] = qLogRatio;
  out[12] = sameUnitDiffCase ? 1.0 : 0.0;
  out[13] = lQs.length !== rQs.length ? 1.0 : 0.0;
  out[14] = dirSame ? 1.0 : 0.0;
  out[15] = dirConflict ? 1.0 : 0.0;
  out[16] = strictConflict ? 1.0 : 0.0;
  out[17] = lDir;
  out[18] = rDir;
  out[19] = lNeg && rNeg ? 1.0 : 0.0;
  out[20] = negConflict ? 1.0 : 0.0;
  out[21] = lCond && rCond ? 1.0 : 0.0;
  out[22] = lCond !== rCond ? 1.0 : 0.0;
  out[23] = lPerm && rPerm ? 1.0 : 0.0;
  out[24] = lPerm !== rPerm ? 1.0 : 0.0;
  out[25] = lQs.length > 0 && lQs[0]?.dimension === "bits" ? 1.0 : 0.0;
  out[26] = rQs.length > 0 && rQs[0]?.dimension === "bits" ? 1.0 : 0.0;
  out[27] = lQs.length > 0 && lQs[0]?.dimension === "seconds" ? 1.0 : 0.0;
  out[28] = rQs.length > 0 && rQs[0]?.dimension === "seconds" ? 1.0 : 0.0;
  out[29] = Math.min(segInter / 4.0, 1.0);
  out[30] = Math.min(Math.abs(lTokens.length - rTokens.length) / 20.0, 1.0);
  out[31] = qConflict || dirConflict || strictConflict ? 1.0 : 0.0;
  return out;
}
