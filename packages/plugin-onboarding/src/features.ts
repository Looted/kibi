/**
 * Deterministic structural feature extraction shared bit-for-bit with Python
 * (`train_klom_v1.py`). Zero runtime dependencies.
 */

export const DOC_STRUCT_DIM = 16 as const;
export const SYM_STRUCT_DIM = 16 as const;
export const MATCH_STRUCT_DIM = 16 as const;

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "by",
  "at",
  "from",
  "as",
  "is",
  "are",
  "be",
  "been",
  "was",
  "were",
  "it",
  "its",
  "that",
  "this",
  "these",
  "those",
  "must",
  "shall",
  "should",
  "may",
  "can",
  "will",
  "when",
  "if",
  "then",
  "than",
  "into",
  "all",
  "any",
  "each",
  "every",
  "src",
  "lib",
  "pkg",
  "app",
  "test",
  "tests",
  "spec",
  "ts",
  "js",
  "py",
  "go",
  "rs",
  "java",
  "fn",
  "def",
  "func",
  "pub",
  "export",
  "const",
  "async",
  "function",
]);

const CAMEL_1 = /([A-Z]+)([A-Z][a-z])/g;
const CAMEL_2 = /([a-z0-9])([A-Z])/g;
const SEP_RE = /[/._:\-]+/g;
const WORD_RE = /[a-z0-9]+/g;

export function klomPreprocessCodeProse(text: string): string {
  return text
    .replace(CAMEL_1, "$1 $2")
    .replace(CAMEL_2, "$1 $2")
    .replace(SEP_RE, " ");
}

export function contentSubwords(text: string): string[] {
  const pre = klomPreprocessCodeProse(text).toLowerCase();
  const out: string[] = [];
  for (const m of pre.matchAll(WORD_RE)) {
    const w = m[0];
    if (w && w.length >= 2 && !STOPWORDS.has(w)) out.push(w);
  }
  return out;
}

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

interface Quantity {
  readonly dimension: "bits" | "seconds" | "percent" | "scalar";
  readonly canonicalValue: number;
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
      quantities.push({ dimension: cs[0], canonicalValue: val * cs[1] });
      continue;
    }
    const word = rawUnit.toLowerCase();
    const lower = Object.hasOwn(LOWER_UNITS, word)
      ? LOWER_UNITS[word]
      : undefined;
    if (lower) {
      quantities.push({ dimension: lower[0], canonicalValue: val * lower[1] });
      continue;
    }
    quantities.push({ dimension: "scalar", canonicalValue: val });
  }
  return quantities;
}

const STRONG_MODAL_RE =
  /\b(must|shall|required|mandatory|never|prohibited|forbidden)\b/i;
const SOFT_MODAL_RE = /\b(should|recommended|ought\s+to)\b/i;
const DECL_CONSTRAINT_RE =
  /\b(expires?|timeouts?|time\s+out|returns?\s+4\d\d|rejects?|maximum|minimum|at\s+most|at\s+least|within\s+\d+|capped\s+at|limited\s+to|defaults?\s+to|retained\s+for|retains?|encrypted|enforces?|denies|disallows?|evicts?|throttled|rate[- ]limited|cooldown|idempotent)\b/i;
const NUM_UNIT_OR_HTTP_RE =
  /\b(\d+(?:\.\d+)?\s*(?:ms|s|sec|secs|seconds?|m|min|mins|minutes?|h|hrs?|hours?|d|days?|b|kb|kib|mb|mib|gb|gib|bytes?|%|rps|rpm)|401|403|404|409|413|422|429|503)\b/i;
const RATIONALE_RE =
  /(^\s*(?:why|rationale|motivation|reason)\s*:|\bbecause\b|\bprevents?\b|\bso\s+that\b|\bin\s+order\s+to\b|\bmotivated\s+by\b|\bavoids?\b|\bprotects?\s+against\b)/i;
const QUESTION_TODO_RE =
  /(\?\s*$|^\s*(?:todo|tbd|fixme|open\s+question)\b|\bundecided\b|\bwhether\s+to\b|\bneed\s+to\s+decide\b)/i;
const OBSERVATION_RE =
  /\b(currently|today|as\s+of\s+now|observed|workaround|legacy\s+behavior|existing\s+implementation|presently|for\s+now\s+the\s+code)\b/i;
const BOILERPLATE_RE =
  /(\b(?:npm\s+install| npm\s+run|bun\s+add|bun\s+run|yarn\s+add|pnpm\s+add|pip\s+install|cargo\s+add|go\s+get|git\s+clone|docker\s+run|docker\s+compose)\b|https?:\/\/localhost|\[!\[|\bmit\s+license\b|\bapache\s+license\b|\bcopyright\s+\(c\))/i;
const CHANGELOG_NOISE_RE =
  /(\b(?:changelog|release\s+notes|table\s+of\s+contents|acknowledgements?|contributors?|all\s+rights\s+reserved|pull\s+requests?\s+are\s+welcome)\b|^\s*v?\d+\.\d+\.\d+\s*[-–(])/i;
const HEADING_NORMATIVE_RE =
  /\b(requirements?|polic(?:y|ies)|constraints?|rules?|security|limits?|invariants?|specifications?|sla|quotas?|validation|retention)\b/i;
const HEADING_WHY_RE =
  /\b(why|rationale|context|motivation|background|consequences?|trade-?offs?)\b/i;
const HEADING_QUESTION_RE =
  /\b(open\s+questions?|unresolved|tbd|future\s+decisions?|to\s+decide)\b/i;
const HEADING_SETUP_RE =
  /\b(installation|install|quickstart|quick\s+start|getting\s+started|local\s+development|prerequisites|license|changelog|contributing|badges)\b/i;
const FRAGMENT_RE = /^\s*(\||\$ |> |--|\/\/|#!|import\s+|from\s+\S+\s+import)/;
const NEG_RE =
  /\b(not|never|no|forbid|forbidden|prohibit|prohibited|reject|rejects|deny|denies|disallow|disallows|invalid|expired)\b/i;

export function extractDocSpanFeatures(
  text: string,
  heading = "",
): Float32Array {
  const f = new Float32Array(DOC_STRUCT_DIM);
  const t = text.trim();
  const h = heading.trim();
  const words = Array.from(t.toLowerCase().matchAll(WORD_RE));
  f[0] = STRONG_MODAL_RE.test(t) ? 1.0 : 0.0;
  f[1] = SOFT_MODAL_RE.test(t) ? 1.0 : 0.0;
  f[2] = DECL_CONSTRAINT_RE.test(t) ? 1.0 : 0.0;
  f[3] = NUM_UNIT_OR_HTTP_RE.test(t) ? 1.0 : 0.0;
  f[4] = RATIONALE_RE.test(t) ? 1.0 : 0.0;
  f[5] = QUESTION_TODO_RE.test(t) ? 1.0 : 0.0;
  f[6] = OBSERVATION_RE.test(t) ? 1.0 : 0.0;
  f[7] = BOILERPLATE_RE.test(t) ? 1.0 : 0.0;
  f[8] = CHANGELOG_NOISE_RE.test(t) ? 1.0 : 0.0;
  f[9] = HEADING_NORMATIVE_RE.test(h) ? 1.0 : 0.0;
  f[10] = HEADING_WHY_RE.test(h) ? 1.0 : 0.0;
  f[11] = HEADING_QUESTION_RE.test(h) ? 1.0 : 0.0;
  f[12] = HEADING_SETUP_RE.test(h) ? 1.0 : 0.0;
  f[13] = Math.min(words.length / 30.0, 1.0);
  f[14] = FRAGMENT_RE.test(t) ? 1.0 : 0.0;
  f[15] = NEG_RE.test(t) ? 1.0 : 0.0;
  return f;
}

const UPPER_SNAKE_RE = /^[A-Z][A-Z0-9_]{2,}$/;
const SIG_LITERAL_RE =
  /(?:=|:)\s*(?:\d[\d_]*(?:\s*\*\s*\d[\d_]*)*|['"]\d+\s*(?:ms|s|m|h|d|mb|kb|gb)['"])/i;
const LIMIT_WORD_RE =
  /\b(max|min|limit|ttl|timeout|quota|threshold|cap|budget|retention|window|rate|cooldown|expiry|skew|cost|rounds|depth)\b/i;
const TYPE_WORD_RE =
  /\b(options|props|params|args|dto|types|interface|payload|shape|record|metadata|attributes|fields)\b/i;
const WIRING_WORD_RE =
  /\b(register|router|routes|bootstrap|main|index|setup|bind|wire|container|module|mount|configure|init|plugin)\b/i;
const BEHAVIOR_VERB_RE =
  /\b(validate|verify|enforce|check|compute|parse|authenticate|authorize|encrypt|expire|revoke|evict|prune|retry|throttle|reject|sanitize|sign|hash|redact|archive|lock)\b/i;
const PATH_TYPES_RE =
  /(?:^|\/)(?:types?|interfaces?|dtos?|contracts?|schemas?)(?:\/|\.|$)/i;
const PATH_WIRING_RE =
  /(?:^|\/)(?:index|main|cli|router|routes|di|container|wiring|bootstrap)\.[a-z]+$/i;
const PATH_DOMAIN_RE =
  /(?:^|\/)(?:polic(?:y|ies)|validators?|limits?|auth|security|billing|rules?|guards?|quotas?)(?:\/|\.|$)/i;
const SIG_REEXPORT_TYPE_RE =
  /^\s*(?:export\s+\*|export\s*\{|export\s+type\b|type\s+\w+\s*=|interface\s+\w+|typedef\b|pub\s+type\b)/;
const SIG_GUARD_RE =
  /(\bthrow\s+new\b|\braise\s+\w+|\breturn\s+Err\(|\bfmt\.Errorf\(|\bhttp\.Status|\bstatus\(\s*4\d\d)/;

export function extractSymbolFeatures(
  name: string,
  kind: string,
  signature: string,
  filePath: string,
): Float32Array {
  const f = new Float32Array(SYM_STRUCT_DIM);
  const k = kind.trim().toLowerCase();
  const subName = klomPreprocessCodeProse(name);
  const subs = contentSubwords(name);
  f[0] =
    k === "function" ||
    k === "method" ||
    k === "fn" ||
    k === "def" ||
    k === "func"
      ? 1.0
      : 0.0;
  f[1] = k === "class" || k === "struct" || k === "impl" ? 1.0 : 0.0;
  f[2] =
    k === "const" ||
    k === "constant" ||
    k === "var" ||
    k === "let" ||
    k === "static"
      ? 1.0
      : 0.0;
  f[3] =
    k === "type" ||
    k === "interface" ||
    k === "enum" ||
    k === "typealias" ||
    k === "typedef"
      ? 1.0
      : 0.0;
  f[4] = UPPER_SNAKE_RE.test(name.trim()) ? 1.0 : 0.0;
  f[5] = SIG_LITERAL_RE.test(signature) ? 1.0 : 0.0;
  f[6] = LIMIT_WORD_RE.test(subName) ? 1.0 : 0.0;
  f[7] = TYPE_WORD_RE.test(subName) ? 1.0 : 0.0;
  f[8] = WIRING_WORD_RE.test(subName) ? 1.0 : 0.0;
  f[9] = BEHAVIOR_VERB_RE.test(subName) ? 1.0 : 0.0;
  f[10] = PATH_TYPES_RE.test(filePath) ? 1.0 : 0.0;
  f[11] = PATH_WIRING_RE.test(filePath) ? 1.0 : 0.0;
  f[12] = PATH_DOMAIN_RE.test(filePath) ? 1.0 : 0.0;
  f[13] = SIG_REEXPORT_TYPE_RE.test(signature) ? 1.0 : 0.0;
  f[14] = SIG_GUARD_RE.test(signature) ? 1.0 : 0.0;
  f[15] = Math.min(subs.length / 6.0, 1.0);
  return f;
}

const TEST_HELPER_RE =
  /\b(mock|stub|fixture|fake|helper|factory|seed_test|setup_test|teardown)\b/i;
const RAW_INT_RE = /(?<![A-Za-z0-9])(\d+)(?![A-Za-z0-9])/g;
const BOUNDARY_TEST_VERB_RE =
  /\b(rejects?|throws?|aborts?|denies|blocks?|throttles?|invalidates?|closes?|terminates?|expires?|flags?|purges?)\b/i;

function charTrigrams(s: string): Set<string> {
  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (clean.length < 3) {
    return clean ? new Set([clean]) : new Set();
  }
  const out = new Set<string>();
  for (let i = 0; i <= clean.length - 3; i++) {
    out.add(clean.slice(i, i + 3));
  }
  return out;
}

function setIntersectionSize<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  let count = 0;
  for (const item of a) if (b.has(item)) count++;
  return count;
}

function setUnion<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): Set<T> {
  const out = new Set<T>(a);
  for (const item of b) out.add(item);
  return out;
}

export function extractCrossModalFeatures(
  sourceText: string,
  filePath: string,
  reqText: string,
  subjectKey = "",
): Float32Array {
  const f = new Float32Array(MATCH_STRUCT_DIM);
  const srcWords = new Set(contentSubwords(sourceText));
  const pathWords = new Set(contentSubwords(filePath));
  const reqWords = new Set(contentSubwords(reqText));
  const subjParts = subjectKey.toLowerCase().split(".").filter(Boolean);
  const subjWords = new Set(contentSubwords(subjectKey));

  const srcAll = setUnion(srcWords, pathWords);
  const reqAll = setUnion(reqWords, subjWords);

  const interCount = setIntersectionSize(srcWords, reqAll);
  const unionSize = setUnion(srcWords, reqAll).size;
  const jacc = unionSize > 0 ? interCount / unionSize : 0.0;
  const srcCont = srcWords.size > 0 ? interCount / srcWords.size : 0.0;
  const reqCont =
    reqAll.size > 0 ? setIntersectionSize(srcAll, reqAll) / reqAll.size : 0.0;

  let compMatch = 0.0;
  if (subjParts[0]) {
    const compTokens = new Set(contentSubwords(subjParts[0]));
    if (
      compTokens.size > 0 &&
      (setIntersectionSize(compTokens, pathWords) > 0 ||
        setIntersectionSize(compTokens, srcWords) > 0)
    ) {
      compMatch = 1.0;
    }
  }

  let aspectMatch = 0.0;
  if (subjParts.length >= 2) {
    const aspectTokens = new Set(contentSubwords(subjParts.slice(1).join(" ")));
    if (aspectTokens.size > 0) {
      const hit = setIntersectionSize(aspectTokens, srcWords);
      if (hit > 0) aspectMatch = hit / aspectTokens.size;
    }
  }

  const qSrc = extractQuantities(sourceText);
  const qReq = extractQuantities(reqText);
  let bothNum = 0.0;
  let siMatch = 0.0;
  let siConflict = 0.0;
  if (qSrc.length > 0 && qReq.length > 0) {
    bothNum = 1.0;
    for (const qs of qSrc) {
      for (const qr of qReq) {
        if (qs.dimension === qr.dimension && qs.dimension !== "scalar") {
          const denom = Math.max(
            Math.abs(qs.canonicalValue),
            Math.abs(qr.canonicalValue),
            1e-9,
          );
          if (Math.abs(qs.canonicalValue - qr.canonicalValue) / denom <= 1e-3) {
            siMatch = 1.0;
          } else {
            siConflict = 1.0;
          }
        }
      }
    }
  }

  const numsSrc = new Set<number>();
  for (const m of sourceText.replace(/_/g, "").matchAll(RAW_INT_RE)) {
    const d = m[1];
    if (d && d.length <= 12) numsSrc.add(Number(d));
  }
  const numsReq = new Set<number>();
  for (const m of reqText.replace(/_/g, "").matchAll(RAW_INT_RE)) {
    const d = m[1];
    if (d && d.length <= 12) numsReq.add(Number(d));
  }
  const numInter = setIntersectionSize(numsSrc, numsReq);
  const rawNumMatch =
    numsSrc.size > 0 && numsReq.size > 0 && numInter > 0 ? 1.0 : 0.0;
  if (numsSrc.size > 0 && numsReq.size > 0 && numInter === 0 && siMatch < 0.5) {
    bothNum = 1.0;
  }

  const preSrc = klomPreprocessCodeProse(sourceText);
  const negSrc = NEG_RE.test(preSrc);
  const negReq = NEG_RE.test(reqText);
  const bothNeg = negSrc && negReq ? 1.0 : 0.0;
  const boundaryVerb = BOUNDARY_TEST_VERB_RE.test(preSrc) ? 1.0 : 0.0;

  const srcP4 = new Set(
    [...srcWords].filter((w) => w.length >= 4).map((w) => w.slice(0, 4)),
  );
  const reqP4 = new Set(
    [...reqAll].filter((w) => w.length >= 4).map((w) => w.slice(0, 4)),
  );
  const p4Inter = setIntersectionSize(srcP4, reqP4);
  const p4UnionSize = setUnion(srcP4, reqP4).size;
  const p4Jacc = p4UnionSize > 0 ? p4Inter / p4UnionSize : 0.0;
  const p4Cont = srcP4.size > 0 ? p4Inter / srcP4.size : 0.0;

  const tgSrc = charTrigrams([...srcWords].sort().join(" "));
  const tgReq = charTrigrams([...reqAll].sort().join(" "));
  const tgDice =
    tgSrc.size > 0 && tgReq.size > 0
      ? (2.0 * setIntersectionSize(tgSrc, tgReq)) / (tgSrc.size + tgReq.size)
      : 0.0;

  const isHelper = TEST_HELPER_RE.test(preSrc) ? 1.0 : 0.0;
  const disjoint =
    jacc === 0.0 && p4Jacc === 0.0 && compMatch === 0.0 ? 1.0 : 0.0;

  f[0] = jacc;
  f[1] = srcCont;
  f[2] = reqCont;
  f[3] = compMatch;
  f[4] = aspectMatch;
  f[5] = bothNum;
  f[6] = siMatch;
  f[7] = siMatch < 0.5 ? siConflict : 0.0;
  f[8] = rawNumMatch;
  f[9] = bothNeg;
  f[10] = boundaryVerb;
  f[11] = p4Cont;
  f[12] = p4Jacc;
  f[13] = tgDice;
  f[14] = isHelper;
  f[15] = disjoint;
  return f;
}
