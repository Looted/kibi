import { createHash } from "node:crypto";
import {
  rankSubjectCandidates,
  vocabularyTokens,
} from "@getkibi/plugin-builtin";
import {
  type ClaimComparisonPair,
  NEW_PROPERTY_CHOICE,
  NEW_SUBJECT_CHOICE,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingDocSpanInput,
  type OnboardingHarvesterV1,
  type OnboardingRequirementTarget,
  type OnboardingSymbolInput,
  type OnboardingTestBlockInput,
  type OntologyPackV1,
  type PropertyAlignmentV1,
  type PropertyCandidate,
  type SemanticClassifierV1,
  type SubjectCandidate,
  type VocabularyAlignmentV1,
} from "@getkibi/plugin-sdk";

import { composeOnboardingHarvest } from "../../plugins/compose-onboarding-harvester.js";
import { composeOntologyMatches } from "../../plugins/compose-ontology-packs.js";
import { composePropertyRanking } from "../../plugins/compose-property-alignment.js";
import { composeSemanticClassification } from "../../plugins/compose-semantic-classifier.js";
import {
  composeClaimComparison,
  composeSubjectRanking,
} from "../../plugins/compose-vocabulary-alignment.js";
import { filterResolutionForOperation } from "../../plugins/external-allowlist.js";
import type {
  CapabilityModeResolution,
  CapabilityRegistry,
} from "../../plugins/registry.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import {
  type SemanticClaim,
  buildStrictWriteSet,
} from "../../utils/strict-modeling.js";
import { inferPropertyValueDimension } from "../modeling/vocabulary-alignment.js";
import {
  asImportedRule,
  bootstrapProvenance,
  confidenceBand,
  provenanceBody,
  strictPlan,
  upsert,
  withDocumentBody,
} from "./candidate-helpers.js";
import type { ExistingRequirement } from "./claim-restatement.js";
import {
  normalizeClaimStatement,
  shareSubjectFacts,
} from "./requirement-claims.js";
import type {
  BootstrapEvidence,
  Candidate,
  SourceOnlySignal,
} from "./types.js";

const BOOTSTRAP_OPERATION = "kb_plan_bootstrap";
const PARAPHRASE_CONFIDENCE_FLOOR = 0.75;
const DOC_OBSERVATION_CONFIDENCE_FLOOR = 0.7;
const DOC_INTENT_CONFIDENCE_FLOOR = 0.75;
const CODE_INVARIANT_CONFIDENCE_FLOOR = 0.7;
const CROSS_MODAL_MATCH_CONFIDENCE_FLOOR = 0.55;
const MAX_HARVEST_DOC_SPANS = 128;
const MAX_HARVEST_SYMBOLS = 256;
const MAX_HARVEST_TEST_BLOCKS = 256;

function shortHash(...parts: readonly string[]): string {
  return createHash("sha256")
    .update(parts.join("\u0000"))
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}

/**
 * True when an offline external provider can change canonical bootstrap
 * results (`replace` or `augment`). A provider bound only in `shadow` mode
 * never changes canonical results, so it does not turn enrichment on.
 */
function hasOfflineExternalBinding<T>(
  resolution: CapabilityModeResolution<T>,
): boolean {
  const filtered = filterResolutionForOperation(
    resolution,
    BOOTSTRAP_OPERATION,
  );
  return filtered.replace !== null || filtered.augment.length > 0;
}

interface StrictCandidateMeta {
  readonly index: number;
  readonly candidate: Candidate;
  readonly reqStep: Readonly<Record<string, unknown>>;
  readonly subjStep: Readonly<Record<string, unknown>>;
  readonly propStep: Readonly<Record<string, unknown>>;
  readonly subjectKey: string;
  readonly propertyKey: string;
  readonly operator: SemanticClaim["operator"];
  readonly value: SemanticClaim["value"];
  readonly source: string;
  readonly textRef: string | undefined;
  readonly rationale: string | undefined;
  readonly reqBody: string | undefined;
}

function readStrictCandidateMeta(
  candidate: Candidate,
  index: number,
): StrictCandidateMeta | null {
  if (candidate.entityType !== "req") return null;
  const reqStep = candidate.applyPlan.find((step) => step.type === "req");
  const subjStep = candidate.applyPlan.find(
    (step) =>
      step.type === "fact" &&
      (step.properties as Record<string, unknown> | undefined)?.fact_kind ===
        "subject",
  );
  const propStep = candidate.applyPlan.find(
    (step) =>
      step.type === "fact" &&
      (step.properties as Record<string, unknown> | undefined)?.fact_kind ===
        "property_value",
  );
  if (!reqStep || !subjStep || !propStep) return null;
  const propProps = propStep.properties as Record<string, unknown>;
  const reqProps = (reqStep.properties ?? {}) as Record<string, unknown>;
  const subjectKey = propProps.subject_key;
  const propertyKey = propProps.property_key;
  const operator = propProps.operator;
  if (
    typeof subjectKey !== "string" ||
    typeof propertyKey !== "string" ||
    typeof operator !== "string"
  ) {
    return null;
  }
  const polarity = propProps.polarity;
  let resolvedOp = operator as SemanticClaim["operator"];
  let value: SemanticClaim["value"];
  if (typeof polarity === "string") {
    resolvedOp = "polarity";
    value = polarity;
  } else if (typeof propProps.value_bool === "boolean") {
    resolvedOp = "bool";
    value = propProps.value_bool;
  } else if (typeof propProps.value_int === "number") {
    value = propProps.value_int;
  } else if (typeof propProps.value_number === "number") {
    value = propProps.value_number;
  } else if (Array.isArray(propProps.value_set)) {
    value = propProps.value_set as readonly string[];
  } else if (typeof propProps.value_string === "string") {
    value = propProps.value_string;
  } else {
    return null;
  }
  const doc = reqStep.document as { body?: unknown } | undefined;
  const relWithSource = candidate.relationships.find(
    (rel) => typeof (rel as { source?: unknown }).source === "string",
  ) as { source?: string } | undefined;
  const textRef =
    typeof reqProps.text_ref === "string" ? reqProps.text_ref : undefined;
  return {
    index,
    candidate,
    reqStep,
    subjStep,
    propStep,
    subjectKey,
    propertyKey,
    operator: resolvedOp,
    value,
    source:
      textRef ??
      relWithSource?.source ??
      `${candidate.sourcePath || "bootstrap"}:${candidate.candidateId}`,
    textRef,
    rationale:
      typeof reqProps.rationale === "string" ? reqProps.rationale : undefined,
    reqBody: typeof doc?.body === "string" ? doc.body : undefined,
  };
}

function rebuildAlignedCandidate(
  meta: StrictCandidateMeta,
  newSubjectKey: string,
  newPropertyKey: string,
  extraEvidence: readonly string[],
): Candidate {
  const rebuilt = buildStrictWriteSet({
    claim: {
      source: `${meta.source}:${meta.candidate.candidateId}`,
      subjectKey: newSubjectKey,
      propertyKey: newPropertyKey,
      operator: meta.operator,
      value: meta.value,
      confidence: meta.candidate.confidence,
      ...(meta.textRef ? { provenance: meta.textRef } : {}),
    },
    statement: meta.candidate.title,
  });
  if (!rebuilt.isStrict) return meta.candidate;
  const applyPlan = strictPlan(rebuilt).map((step) => {
    if (step.type !== "req") return step;
    let next: Readonly<Record<string, unknown>> = meta.textRef
      ? asImportedRule(step, meta.textRef)
      : step;
    if (meta.rationale) {
      next = {
        ...next,
        properties: {
          ...(next.properties as Record<string, unknown> | undefined),
          rationale: meta.rationale,
        },
      };
    }
    if (meta.reqBody !== undefined) {
      next = { ...next, document: { body: meta.reqBody } };
    }
    return next;
  });
  return {
    ...meta.candidate,
    evidence: [...meta.candidate.evidence, ...extraEvidence],
    relationships: rebuilt.relationships.map(({ type, from, to }) => ({
      type,
      from,
      to,
    })),
    applyPlan,
  };
}

interface ExtractedHarvestInputs {
  readonly docSpans: readonly OnboardingDocSpanInput[];
  readonly docSourcePaths: ReadonlyMap<string, string>;
  readonly symbols: readonly OnboardingSymbolInput[];
  readonly symbolSourcePaths: ReadonlyMap<string, string>;
  readonly symbolLines: ReadonlyMap<string, number>;
  readonly testBlocks: readonly OnboardingTestBlockInput[];
}

function extractHarvestInputs(
  evidence: readonly BootstrapEvidence[],
  includeGenericMarkdown: boolean,
): ExtractedHarvestInputs {
  const docSpans: OnboardingDocSpanInput[] = [];
  const docSourcePaths = new Map<string, string>();
  const symbols: OnboardingSymbolInput[] = [];
  const symbolSourcePaths = new Map<string, string>();
  const symbolLines = new Map<string, number>();
  const testBlocks: OnboardingTestBlockInput[] = [];

  for (const item of evidence) {
    const relativePath = item.relativePath ?? item.label;
    const sourcePath = item.absolutePath ?? relativePath;
    const content = item.content;
    if (typeof content !== "string" || content.length === 0) continue;

    if (
      item.kind === "generic_markdown" &&
      includeGenericMarkdown &&
      docSpans.length < MAX_HARVEST_DOC_SPANS
    ) {
      let heading: string | undefined;
      let fenced = false;
      let inKibiManaged = false;
      for (const [idx, rawLine] of content.split(/\r?\n/).entries()) {
        if (docSpans.length >= MAX_HARVEST_DOC_SPANS) break;
        if (/^\s*(```|~~~)/.test(rawLine)) {
          fenced = !fenced;
          continue;
        }
        if (fenced) continue;
        if (/<!--\s*BEGIN kibi-managed\b/i.test(rawLine)) {
          inKibiManaged = true;
          continue;
        }
        if (inKibiManaged) {
          if (/<!--\s*END kibi-managed\b/i.test(rawLine)) inKibiManaged = false;
          continue;
        }
        const headingMatch = rawLine.match(/^\s*#+\s*(.+)/);
        if (headingMatch?.[1]) {
          const text = headingMatch[1].trim();
          heading = looksLikeCredentialText(text) ? undefined : text;
          continue;
        }
        const statement = normalizeClaimStatement(rawLine);
        const isQuestionOrTodo = /\?\s*$|^\s*(?:todo|tbd|fixme)\b/i.test(
          statement,
        );
        if (
          !statement ||
          statement.length < 18 ||
          /^[-:| ]+$/.test(statement) ||
          (!isQuestionOrTodo && /\b(must|shall|should)\b/i.test(statement)) ||
          looksLikeCredentialText(statement)
        ) {
          continue;
        }
        const lineNo = idx + 1;
        const spanKey = `${relativePath}#L${lineNo}`;
        docSpans.push({
          spanKey,
          path: relativePath,
          line: lineNo,
          ...(heading ? { heading } : {}),
          text: statement,
        });
        docSourcePaths.set(spanKey, sourcePath);
      }
    } else if (
      item.kind === "source_symbols" &&
      symbols.length < MAX_HARVEST_SYMBOLS
    ) {
      const seenInFile = new Set<string>();
      for (const [idx, rawLine] of content.split(/\r?\n/).entries()) {
        if (symbols.length >= MAX_HARVEST_SYMBOLS) break;
        const trimmed = rawLine.trim();
        if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("#")) {
          continue;
        }
        let kind: string | undefined;
        let name: string | undefined;
        const tsExport = rawLine.match(
          /^\s*export\s+(?:default\s+)?(?:async\s+)?(function|class|const|let|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
        );
        if (tsExport) {
          kind = tsExport[1];
          name = tsExport[2];
        } else {
          const pyDecl = rawLine.match(
            /^(def|class)\s+([A-Za-z_][A-Za-z0-9_]*)\b/,
          );
          if (pyDecl) {
            kind = pyDecl[1] === "def" ? "function" : "class";
            name = pyDecl[2];
          } else {
            const pyConst = rawLine.match(/^([A-Z][A-Z0-9_]{2,})\s*=\s*\S/);
            if (pyConst) {
              kind = "const";
              name = pyConst[1];
            } else {
              const rustPub = rawLine.match(
                /^\s*pub\s+(?:async\s+)?(fn|struct|enum|trait|type|const|static)\s+([A-Za-z_][A-Za-z0-9_]*)\b/,
              );
              if (rustPub) {
                kind = rustPub[1] === "fn" ? "function" : rustPub[1];
                name = rustPub[2];
              } else {
                const goDecl = rawLine.match(
                  /^(func|type|const|var)\s+(?:\([^)]*\)\s*)?([A-Z][A-Za-z0-9_]*)\b/,
                );
                if (goDecl) {
                  kind = goDecl[1] === "func" ? "function" : goDecl[1];
                  name = goDecl[2];
                }
              }
            }
          }
        }
        if (!kind || !name || seenInFile.has(name)) continue;
        seenInFile.add(name);
        const symbolKey = `${relativePath}::${name}`;
        symbols.push({
          symbolKey,
          path: relativePath,
          name,
          kind,
          signature: trimmed.slice(0, 200),
        });
        symbolSourcePaths.set(symbolKey, sourcePath);
        symbolLines.set(symbolKey, idx + 1);
      }
    } else if (
      item.kind === "test_topology" &&
      testBlocks.length < MAX_HARVEST_TEST_BLOCKS
    ) {
      let suiteTitle: string | undefined;
      let sawRustTestAttr = false;
      for (const [idx, rawLine] of content.split(/\r?\n/).entries()) {
        if (testBlocks.length >= MAX_HARVEST_TEST_BLOCKS) break;
        const suiteMatch = rawLine.match(
          /^\s*(?:describe|context)(?:\.(?:only|skip))?\s*\(\s*(['"`])([^'"`]+)\1/,
        );
        if (suiteMatch?.[2]) {
          suiteTitle = suiteMatch[2].trim();
          continue;
        }
        const jsTest = rawLine.match(
          /^\s*(?:it|test)(?:\.(?:only|skip|concurrent))?\s*\(\s*(['"`])([^'"`]+)\1/,
        );
        let testTitle: string | undefined = jsTest?.[2]?.trim();
        if (!testTitle) {
          const pyTest = rawLine.match(/^\s*def\s+(test_[A-Za-z0-9_]+)\s*\(/);
          if (pyTest?.[1]) testTitle = pyTest[1];
        }
        if (!testTitle) {
          const goTest = rawLine.match(/^\s*func\s+(Test[A-Za-z0-9_]+)\s*\(/);
          if (goTest?.[1]) testTitle = goTest[1];
        }
        if (!testTitle) {
          if (/^\s*#\[(?:tokio::)?test\b/.test(rawLine)) {
            sawRustTestAttr = true;
            continue;
          }
          if (sawRustTestAttr) {
            const rustFn = rawLine.match(
              /^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/,
            );
            sawRustTestAttr = false;
            if (rustFn?.[1]) testTitle = rustFn[1];
          }
        } else {
          sawRustTestAttr = false;
        }
        if (!testTitle) continue;
        const lineNo = idx + 1;
        testBlocks.push({
          testKey: `${relativePath}#L${lineNo}`,
          path: relativePath,
          line: lineNo,
          ...(suiteTitle ? { suiteTitle } : {}),
          testTitle,
        });
      }
    }
  }

  return {
    docSpans,
    docSourcePaths,
    symbols,
    symbolSourcePaths,
    symbolLines,
    testBlocks,
  };
}

function buildHarvestedDocFactCandidate(
  span: OnboardingDocSpanInput,
  sourcePath: string,
  kind: "observation" | "open_question",
  confidence: number,
): Candidate {
  const rounded = Number(confidence.toFixed(2));
  const id = `FACT-HARVEST-${kind === "open_question" ? "QUESTION" : "OBS"}-${shortHash(span.path, String(span.line), span.text)}`;
  const entity = {
    type: "fact",
    id,
    title: span.text,
    status: "active",
    fact_kind: "observation",
    source: `bootstrap:onboarding-harvester:${span.path}`,
    text_ref: `${span.path}#L${span.line}`,
    tags: [
      "bootstrap",
      "bootstrap:harvested-doc",
      kind === "open_question" ? "review:open-question" : "claim:observation",
    ],
  };
  return {
    candidateId: `harvest:doc:${id.toLowerCase()}`,
    entityType: "fact",
    title: span.text,
    sourceKind: "generic_markdown",
    sourcePath,
    confidence: rounded,
    confidenceBand: confidenceBand(rounded),
    evidence: [
      `harvested_doc_${kind}:${span.path}#L${span.line}`,
      ...(span.heading ? [`heading:${span.heading}`] : []),
    ],
    relationships: [],
    applyPlan: [
      withDocumentBody(
        upsert(entity),
        provenanceBody(
          span.text,
          bootstrapProvenance(
            "onboarding harvester",
            `${span.path} line ${span.line}`,
            rounded,
          ),
        ),
      ),
    ],
  };
}

const CREDENTIAL_NAME_RE =
  /(?:KEY|SECRET|TOKEN|PASS|PWD|CREDENTIAL|PRIVATE|AUTH)/i;
const CREDENTIAL_URL_RE = /:\/\/[^/\s:@]+:(?![.…<${*])[^/\s@]+@/;
const QUOTED_TOKEN_LITERAL_RE = /["'`]([A-Za-z0-9+/=_-]{16,})["'`]/g;
// NAME=value written the way code and environment files write it.
const CREDENTIAL_ENV_RE =
  /(?:[A-Z_](?:SECRET|TOKEN|KEY|PASS|PASSWORD|PWD)|(?:_|api)(?:secret|token|[Kk]ey))\s*=\s*["']?(?![.…<$"'])\S|(?<![A-Za-z])(?:_auth\s*=\s*\S|(?:PASS|pass|pwd)=(?![.…<$"'])\S)/;
// The word written after a credential word, past any "for staging", "is",
// "=", "must be" or "admin /". It is only looked ahead at, so it can itself be
// the next credential word, as in "secret key".
const CREDENTIAL_FOLLOWED_BY_RE =
  /(?:pass(?:word|wd|phrase|code)?|pwd|secret|token|credential|(?<!\b(?:cache|partition|primary|sort|foreign|idempotency|keyboard|composite|unique|map|object|row|routing|shard|lookup|index|shortcut|translation|subject|property|registry|public)[\s_-]?)key)s?(?![A-Za-z_])(?:\s+(?:for|of|on)(?:\s+[\w-]+){1,3}?(?=\s*(?:[:=]|is\b|was\b|are\b|must\b)))?(?:[\s*_"'`(:=,]|\b(?:is|was|are|be|must|shall|should|will|to|of|as|set|currently|now)\b|[\w.@-]+\s+\/\s+)*(?=([^\s*"'`(),]+))/gi;
// "use hunter2pass as the password".
const CREDENTIAL_PRECEDED_BY_RE =
  /([^\s*"'`(),]+)["'`*]*\s+(?:as|for)\s+(?:the|a|an|its|their)\s+(?:\w+\s+)?(?:password|passphrase|passcode|secret|token|api[\s_-]?key)\b/gi;
// A package integrity string is published, not secret.
const PUBLISHED_DIGEST_RE = /\bsha(?:1|256|384|512)-[A-Za-z0-9+/]{20,}={0,2}/gi;
// Issued key formats that are credentials wherever they appear.
const CREDENTIAL_ISSUED_KEY_RE =
  /\b(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{6,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})/;
// "PIN 4821" needs no link between the capitals and the digits.
const CREDENTIAL_PIN_RE = /(?<![A-Za-z])PIN[\s*_"'`]*\d{3,}/;
// "Authorization: Bearer 9f8e7d6c" writes the token out after the scheme.
const CREDENTIAL_BEARER_RE =
  /\bbearer\s+(?=[\w.~+/=-]*\d)(?=[\w.~+/=-]*[A-Za-z])[\w.~+/=-]{8,}/i;
const CREDENTIAL_SHAPE_RES = [
  CREDENTIAL_URL_RE,
  CREDENTIAL_ENV_RE,
  CREDENTIAL_ISSUED_KEY_RE,
  CREDENTIAL_PIN_RE,
  CREDENTIAL_BEARER_RE,
];

// The screen leans towards withholding: a line that gives a credential a value
// is kept only when what it gives reads as a description from the lists below.
// A withheld line is still listed for the person, who can author it by hand.

// Algorithm, encoding and format names say what a value is, not what it holds.
const ALGORITHM_NAME_RE =
  /^(?:(?:hmac-?)?sha-?\d*|hmac|md5|crc32|ed25519|ed448|x25519|x448|secp\d+[rk]1|p-?(?:256|384|521)|(?:rsa|aes|dsa|ecdsa|ecdh)(?:-?\d+)?|gcm|cbc|ctr|oaep|pss|chacha20|poly1305|argon2(?:id|i|d)?\d*|bcrypt(?:2[abxy])?|scrypt|pbkdf2|hkdf|[ehrp]s(?:256|384|512)k?|base(?:16|32|58|62|64|85)(?:url)?|hex(?:adecimal|64|32)?|ascii|unicode|utf-?(?:8|16|32)|nfk?[cd]|uuid(?:v?\d)?|ulid|pem|der|jwts?|jwk|jwe|jws|paseto|oauth2?|oidc|saml2?|sso|mfa|totp|hotp|webauthn|fido2?|m?tls(?:v?1\.\d)?|x\.?509|pkcs\d+|zxcvbn)$/i;
// Words that say something about a credential without spelling it.
const DESCRIPTIONS = new Set(
  (
    "rotated hashed encrypted salted peppered stored kept held read loaded injected fetched supplied provided issued managed " +
    "generated created derived changed reset renewed expired validated verified revoked revocable checked entered masked " +
    "redacted scoped signed sent transmitted passed mounted encoded normalised normalized compliant compatible formatted " +
    "prefixed suffixed users clients missing included required case mode credential credentials disabled enabled required optional handled protected excluded omitted removed deleted deactivated confirmed limited " +
    "restricted shared exposed logged committed configured obtained retrieved returned supported allowed rejected " +
    "compared collected cleared tied bound lived sensitive insensitive " +
    "retained purged archived invalidated refreshed reviewed audited documented recorded tracked monitored displayed printed " +
    "shown written persisted cached copied uploaded downloaded regenerated reissued wiped " +
    "private secret confidential unique random strong long longer short opaque memorable different distinct separate same " +
    "empty unset blank hidden secure safe valid invalid fresh new configurable available present absent temporary " +
    "single-use one-time write-only environment variable " +
    "in from by via through with without per under inside outside on for to of as at between after before when if unless until " +
    "least most minimum maximum more less fewer exactly up one any each " +
    "see use used vault manager keychain keyring " +
    "string number boolean text " +
    "token tokens key keys authentication authorization scheme header email username user password passwords " +
    "passkey certificate api server service gateway provider policy rules rotation reset hashing field prompt " +
    "file store flow grant protection based login auth and or instead"
  ).split(" "),
);
const FILLER_RE =
  /^(?:(?:a|an|the|its|their|your|our|his|her|not|no|never|always|only|also|then|still|either|both|be|being|securely|randomly|uniquely|regularly|automatically|cryptographically|periodically|explicitly|permanently|currently|now|bearer|basic)\s+)+/i;
const QUANTITY_RE =
  /^(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|sixteen)\+?(?:\s*(?:to|or|and|-)\s*(?:\d+|more))*[\s+-]*(?:character|char|digit|byte|bit|word|symbol|letter|day|hour|minute|second|month|year|time|attempt)s?\b/i;

/** A stand-in such as `<key>`, `$TOKEN`, `...`, `JWT_SECRET` or `xxxx`. */
function isPlaceholder(word: string): boolean {
  return (
    /^(?:[.…<$[{%~]|\*|\.{0,2}\/|your[-_])/i.test(word) ||
    /^(?:x{3,}|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|X(?:-[A-Z][a-z]*)+)$/.test(word) ||
    /^[\w-]+\.(?:env|json|ya?ml|toml|ini|conf|txt|md|pem|key)$/i.test(word)
  );
}

function isAlgorithmName(word: string): boolean {
  // "AES-256-GCM" is one name; bare digits are a value.
  return (
    ALGORITHM_NAME_RE.test(word) ||
    (/[A-Za-z]/.test(word) &&
      word
        .split("-")
        .every((part) => ALGORITHM_NAME_RE.test(part) || /^\d+$/.test(part)))
  );
}

/**
 * True when the text after a link describes the credential: a property, a size,
 * an algorithm or a placeholder. Text set in quotes is a value unless it is a
 * placeholder or an algorithm name.
 */
function describesCredential(text: string): boolean {
  const start = text.replace(/^[\s*_:=]+/, "");
  const quoted = start.match(/^(["'`])([^"'`]+)\1/)?.[2];
  if (quoted !== undefined) {
    return isPlaceholder(quoted) || isAlgorithmName(quoted);
  }
  const phrase = start.replace(FILLER_RE, "");
  const word = (phrase.match(/^[^\s,;()|"'`]*/) as RegExpMatchArray)[0].replace(
    /[*_.:!?\]}]+$/,
    "",
  );
  // Nothing written, or only digits that count something.
  if (!/[A-Za-z0-9<$.…*[{]/.test(phrase) || QUANTITY_RE.test(phrase)) {
    return true;
  }
  const lower = word.toLowerCase();
  const parts = lower.split("-");
  return (
    isPlaceholder(phrase) ||
    isAlgorithmName(word) ||
    // "username/password" names two fields.
    lower
      .split("/")
      .every((part) => DESCRIPTIONS.has(part)) ||
    (parts.length > 1 &&
      (parts[0] === "per" || DESCRIPTIONS.has(parts.at(-1) as string))) ||
    // "OWASP2021 compliant" names a standard.
    /^\S+\s+(?:compliant|compatible|encoded|formatted)\b/i.test(phrase)
  );
}

// Nouns whose value is a credential; "key" and "token" need a kind.
const NOUN =
  "(?<![A-Za-z])(?:pass(?:word|wd|phrase|code)|requirepass|pwd|pw|mot de passe|secret(?:[\\s_-]+access)?(?:[\\s_-]+key)?|credential|(?:api|access|private)[\\s_-]?(?:key|token)|login|auth)s?(?![A-Za-z])";
// "for the staging DB", ", which must stay private,".
const ASIDE =
  "(?:\\s+(?:for|of|on)(?:\\s+[\\w-]+){1,4}?|\\s*,\\s*which\\b[^,]*,)?";
// What makes the words that follow the value of the noun before.
const LINK =
  "(?:=|:|(?:(?:is|was|are|been)\\s+)?(?:changed|reset|updated|rotated)\\s+to\\b|(?:is|was|are)(?:\\s+to\\s+(?:be|remain|stay))?\\b|(?:equals?|remains?)\\b|(?:must|shall|should|will)\\s*:|(?:must|shall|should|will)\\s+(?:always\\s+)?(?:(?:be|remain|stay)(?:\\s+(?:set|changed|reset|updated)\\s+to)?|equal|match|use)\\b|(?:be\\s+)?(?:set|changed|reset|updated)\\s+to\\b)";
// Each match ends where the value, or its description, begins.
const VALUE_LEADS = [
  new RegExp(`${NOUN}[*_"'\`\\]]*${ASIDE}\\s*${LINK}`, "gi"),
  // "PIN is 4821"; "pin" in lower case is ordinarily a verb.
  new RegExp(
    `(?<![A-Za-z])(?:PIN|[Pp]in(?=\\s+number)|Pin(?=\\s+code))(?:\\s*[Cc]ode|\\s+[Nn]umber)?(?![A-Za-z])[*_"'\`]*${ASIDE}\\s*${LINK}`,
    "g",
  ),
  // "the pin code is 1234": lower case names a value only before digits.
  new RegExp(`\\bpin code\\s+${LINK}(?=[\\s*_"'\`]*\\d)`, "g"),
  // "set the passphrase to open sesame".
  new RegExp(`\\bset\\s+(?:[\\w-]+\\s+){0,3}?${NOUN}${ASIDE}\\s+to\\b`, "gi"),
  // "MySQL root must be set to rootroot".
  /(?<![A-Za-z])(?:root|admin|administrator|superuser|(?:user\s+)?account)\s+(?:(?:must|shall|should|will)\s+(?:be\s+)?)?set\s+to\b/gi,
  // "use the password x", "with passphrase x".
  /\b(?:use|uses|using|with|enter|type)\s+(?:(?:the|a|an)\s+)?(?:[\w-]+\s+){0,2}?(?:passphrase|password|passcode)\b/gi,
  // "log in with x", "sign in to Kibana using x", "authenticate with x".
  /\b(?:(?:log|sign)(?:s|ed|ging|ing)?[\s-]?(?:in|on)|login|authenticat(?:e|es|ed|ing))\b(?:\s+(?:to|as)\s+(?:the\s+)?[\w.@-]+){0,2}\s+(?:with|using)\b/gi,
  /\bwith\s+bearer\b/gi,
];
// "use x as the password", "admin:admin as its login".
const USED_AS_RE =
  /\b(?:use|uses|using|set|enter|type)\s+(?:(?:the|a|an)\s+)?(["'`]?[^\s"'`,]+["'`]?)\s+as\s+(?:the|a|an|its|their)\s+(?:[\w-]+\s+){0,2}?(?:password|passphrase|passcode|secret|credentials?|login|api[\s_-]?(?:key|token))\b/i;
// "credentials admin/admin123", "Admin login admin pa55word".
const ACCOUNT_PAIR_RE =
  /(?:credentials?|\blog[io]n)\b[\s*_"'`]*(?:admin|administrator|root|superuser|operator|guest|demo|test|testuser|user|[\w.-]+@[\w.-]+)(?:\s*[/:]\s*|\s+(?=\S*\d))([^\s"'`,;()]+)/i;

function writesOutAssignedCredential(text: string): boolean {
  for (const lead of VALUE_LEADS) {
    for (const match of text.matchAll(lead)) {
      if (!describesCredential(text.slice(match.index + match[0].length))) {
        return true;
      }
    }
  }
  return [USED_AS_RE, ACCOUNT_PAIR_RE].some((pattern) => {
    const value = pattern.exec(text)?.[1];
    return value !== undefined && !describesCredential(value);
  });
}

const MAX_PARAPHRASE_REQS_PER_CANDIDATE = 16;
const PARAPHRASE_TOKEN_RE = /[a-z0-9]{3,}/g;

function shannonEntropy(value: string): number {
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * True when a word looks like a secret value: at least six characters, with a
 * letter and a digit or a password symbol, and not a path, a file name, a
 * version, a KB id or a lowercase kebab or snake identifier.
 */
function isSecretValue(word: string): boolean {
  const core = word.replace(/^[[<{]+|[\]>}.,;:!?]+$/g, "");
  return (
    core.length >= 6 &&
    /[A-Za-z]/.test(core) &&
    /[\d!@#$%^&*+=~]/.test(word.replace(/[.,;:]+$/, "")) &&
    !/[/\\]|@$|^[@.$-]|\.[a-z]{1,5}$|^v\d+(?:\.\d+)+/.test(core) &&
    !/^[A-Z][A-Z0-9]*(?:-[A-Za-z0-9]+)+$|^[a-z]+(?:[-_.][a-z0-9]+)+$/.test(core)
  );
}

/**
 * True when a word holds an unbroken run that reads as a key rather than a
 * name: twenty or more letters and digits that are not a hex digest, or
 * sixteen or more mixing both cases with digits, with high entropy and digits in
 * more than one place. Paths,
 * package names and ids break at their separators.
 */
function holdsRandomRun(text: string): boolean {
  return text
    .replace(PUBLISHED_DIGEST_RE, " ")
    .split(/[^A-Za-z0-9]+/)
    .some(
      (run) =>
        // A key scatters its digits; a name such as ExtractorV2Input does not.
        /\d\D+\d/.test(run) &&
        /[A-Za-z]/.test(run) &&
        ((run.length >= 20 && !/^[0-9a-f]+$/i.test(run)) ||
          (run.length >= 16 && /[a-z]/.test(run) && /[A-Z]/.test(run))) &&
        shannonEntropy(run) >= 3.5,
    );
}

/**
 * True when a documentation line writes out a credential: a URL with a
 * user:password part, an issued key, a NAME=value assignment, a credential
 * given a value that is not a description, a secret-looking value next to a
 * credential word, or a long random run. Such lines never become facts.
 */
export function looksLikeCredentialText(text: string): boolean {
  if (CREDENTIAL_SHAPE_RES.some((shape) => shape.test(text))) return true;
  for (const pattern of [
    CREDENTIAL_FOLLOWED_BY_RE,
    CREDENTIAL_PRECEDED_BY_RE,
  ]) {
    for (const match of text.matchAll(pattern)) {
      const word = match[1] as string;
      // FOLLOWED_BY only looks ahead at the word, PRECEDED_BY starts on it.
      const at = text.indexOf(word, match.index);
      if (isSecretValue(word) && !describesCredential(text.slice(at))) {
        return true;
      }
    }
  }
  return writesOutAssignedCredential(text) || holdsRandomRun(text);
}

function looksLikeCredentialSymbol(name: string, signature: string): boolean {
  if (CREDENTIAL_NAME_RE.test(name)) return true;
  if (CREDENTIAL_URL_RE.test(signature)) return true;
  for (const match of signature.matchAll(QUOTED_TOKEN_LITERAL_RE)) {
    const literal = match[1];
    if (literal && shannonEntropy(literal) >= 3.5) return true;
  }
  return false;
}

function selectParaphraseTargets(
  candTitle: string,
  existing: readonly ExistingRequirement[],
): readonly ExistingRequirement[] {
  if (existing.length <= MAX_PARAPHRASE_REQS_PER_CANDIDATE) return existing;
  const candTokens = new Set(
    candTitle.toLowerCase().match(PARAPHRASE_TOKEN_RE) ?? [],
  );
  if (candTokens.size === 0) return [];
  const scored: Array<{ req: ExistingRequirement; overlap: number }> = [];
  for (const req of existing) {
    const reqText = (req.semanticText || req.title).toLowerCase();
    const reqTokens = new Set(reqText.match(PARAPHRASE_TOKEN_RE) ?? []);
    let overlap = 0;
    for (const tok of candTokens) {
      if (reqTokens.has(tok)) overlap += 1;
    }
    if (overlap > 0) scored.push({ req, overlap });
  }
  scored.sort((a, b) => b.overlap - a.overlap);
  return scored
    .slice(0, MAX_PARAPHRASE_REQS_PER_CANDIDATE)
    .map((entry) => entry.req);
}

function buildCodeInvariantCandidate(
  sym: OnboardingSymbolInput,
  sourcePath: string,
  line: number | undefined,
  confidence: number,
): Candidate {
  const rounded = Number(confidence.toFixed(2));
  const lineRef = line ? `${sym.path}#L${line}` : sym.path;
  const id = `FACT-HARVEST-INVARIANT-${shortHash(sym.path, sym.name)}`;
  const title = `Code invariant ${sym.name} in ${sym.path}`;
  const entity = {
    type: "fact",
    id,
    title,
    status: "active",
    fact_kind: "observation",
    source: `bootstrap:onboarding-harvester:${sym.path}`,
    text_ref: lineRef,
    tags: ["bootstrap", "bootstrap:code-invariant", "review:confirm-intent"],
  };
  return {
    candidateId: `harvest:invariant:${id.toLowerCase()}`,
    entityType: "fact",
    title,
    sourceKind: "source_symbols",
    sourcePath,
    confidence: rounded,
    confidenceBand: confidenceBand(rounded),
    evidence: [
      `harvested_code_invariant:${sym.path}::${sym.name}`,
      `symbol_role:${sym.path}::${sym.name}=config_invariant`,
    ],
    relationships: [],
    applyPlan: [
      withDocumentBody(
        upsert(entity),
        provenanceBody(
          title,
          bootstrapProvenance("onboarding harvester", lineRef, rounded),
        ),
      ),
    ],
  };
}

/**
 * Check whether an offline external capability binding that consumes existing
 * KB requirements (vocabulary alignment or onboarding harvester) is active.
 */
export async function hasActiveOfflineBootstrapPlugins(
  context: OperationContext,
): Promise<boolean> {
  if (!context.ensurePlugins) return false;
  try {
    const registry = await context.ensurePlugins();
    const [vocabRes, onboardRes] = await Promise.all([
      registry.resolveVocabularyAlignment(),
      registry.resolveOnboardingHarvester(),
    ]);
    return (
      hasOfflineExternalBinding(vocabRes) ||
      hasOfflineExternalBinding(onboardRes)
    );
  } catch {
    return false;
  }
}

/**
 * Enrich a bootstrap plan using configured offline (`permissions.network === false`)
 * capability providers (`semanticClassifier`, `vocabularyAlignment`,
 * `propertyAlignment`, `ontologyPack`, `onboardingHarvester`).
 *
 * When no offline external capability provider is active for this workspace,
 * returns the input candidates and signals unchanged. External providers that
 * declare `permissions.network: true` are excluded by
 * `filterResolutionForOperation` for `kb_plan_bootstrap`.
 */
export async function enrichBootstrapWithOfflineSemantics(
  context: OperationContext,
  input: Readonly<{
    builtCandidates: readonly Candidate[];
    claimedCandidates: readonly Candidate[];
    builtSignals: readonly SourceOnlySignal[];
    claimedSignals: readonly SourceOnlySignal[];
    existingRequirements: readonly ExistingRequirement[];
    evidence?: readonly BootstrapEvidence[];
    includeGenericMarkdown?: boolean;
  }>,
): Promise<{
  readonly builtCandidates: readonly Candidate[];
  readonly claimedCandidates: readonly Candidate[];
  readonly builtSignals: readonly SourceOnlySignal[];
  readonly claimedSignals: readonly SourceOnlySignal[];
  readonly diagnostics: readonly string[];
}> {
  if (!context.ensurePlugins) {
    return {
      builtCandidates: input.builtCandidates,
      claimedCandidates: input.claimedCandidates,
      builtSignals: input.builtSignals,
      claimedSignals: input.claimedSignals,
      diagnostics: [],
    };
  }

  let registry: CapabilityRegistry;
  let vocabRes: CapabilityModeResolution<VocabularyAlignmentV1>;
  let propRes: CapabilityModeResolution<PropertyAlignmentV1>;
  let classRes: CapabilityModeResolution<SemanticClassifierV1>;
  let ontoRes: CapabilityModeResolution<OntologyPackV1>;
  let onboardRes: CapabilityModeResolution<OnboardingHarvesterV1>;
  try {
    registry = await context.ensurePlugins();
    [vocabRes, propRes, classRes, ontoRes, onboardRes] = await Promise.all([
      registry.resolveVocabularyAlignment(),
      registry.resolvePropertyAlignment(),
      registry.resolveSemanticClassifiers(),
      registry.resolveOntologyPacks(),
      registry.resolveOnboardingHarvester(),
    ]);
  } catch {
    return {
      builtCandidates: input.builtCandidates,
      claimedCandidates: input.claimedCandidates,
      builtSignals: input.builtSignals,
      claimedSignals: input.claimedSignals,
      diagnostics: [],
    };
  }

  const hasVocab = hasOfflineExternalBinding(vocabRes);
  const hasProp = hasOfflineExternalBinding(propRes);
  const hasClass = hasOfflineExternalBinding(classRes);
  const hasOnto = hasOfflineExternalBinding(ontoRes);
  const hasOnboard = hasOfflineExternalBinding(onboardRes);

  if (!hasVocab && !hasProp && !hasClass && !hasOnto && !hasOnboard) {
    return {
      builtCandidates: input.builtCandidates,
      claimedCandidates: input.claimedCandidates,
      builtSignals: input.builtSignals,
      claimedSignals: input.claimedSignals,
      diagnostics: [],
    };
  }

  const diagnostics: string[] = [];
  const builtLen = input.builtCandidates.length;
  const nextCandidates = [...input.builtCandidates, ...input.claimedCandidates];

  // 1. Paraphrase near-restatement check against existing KB requirements via batched compareClaims
  if (hasVocab && input.existingRequirements.length > 0) {
    const allPairs: ClaimComparisonPair[] = [];
    const candidateIndexByPair = new Map<
      string,
      { readonly idx: number; readonly reqId: string }
    >();
    for (let idx = 0; idx < nextCandidates.length; idx++) {
      const cand = nextCandidates[idx] as Candidate;
      if (
        cand.entityType !== "req" ||
        cand.evidence.some((e) => e.startsWith("possible_restatement:"))
      ) {
        continue;
      }
      const targets = selectParaphraseTargets(
        cand.title,
        input.existingRequirements,
      );
      for (const req of targets) {
        const pairKey = `${cand.candidateId}::${req.id}`;
        allPairs.push({
          pairKey,
          sharedKey: req.id,
          left: { claimText: cand.title },
          right: {
            claimText: req.semanticText || req.title,
            factId: req.id,
          },
        });
        candidateIndexByPair.set(pairKey, { idx, reqId: req.id });
      }
    }
    if (allPairs.length > 0) {
      const compared = await composeClaimComparison(
        vocabRes,
        { pairs: allPairs },
        { operationName: BOOTSTRAP_OPERATION },
      );
      const bestByCandidate = new Map<
        number,
        { readonly reqId: string; readonly confidence: number }
      >();
      for (const judgment of compared.results) {
        if (
          !judgment.sameObligation ||
          judgment.confidence < PARAPHRASE_CONFIDENCE_FLOOR
        ) {
          continue;
        }
        const meta = candidateIndexByPair.get(judgment.pairKey);
        if (!meta) continue;
        const prev = bestByCandidate.get(meta.idx);
        if (!prev || judgment.confidence > prev.confidence) {
          bestByCandidate.set(meta.idx, {
            reqId: meta.reqId,
            confidence: judgment.confidence,
          });
        }
      }
      for (const [idx, hit] of bestByCandidate.entries()) {
        const cand = nextCandidates[idx] as Candidate;
        nextCandidates[idx] = {
          ...cand,
          evidence: [...cand.evidence, `possible_restatement:${hit.reqId}`],
        };
        diagnostics.push(
          `Bootstrap candidate ${cand.candidateId} semantically restates current requirement ${hit.reqId} (confidence ${hit.confidence.toFixed(2)}); it is still planned for review.`,
        );
      }
    }
  }

  // 2. Intra-batch subject & property convergence across strict requirement candidates
  if (hasVocab || hasProp) {
    const seenVocabulary = new Map<
      string,
      {
        subjectKey: string;
        title: string;
        requirements: Array<{ id: string; title: string }>;
      }
    >();
    const seenPropertiesBySubject = new Map<
      string,
      Map<string, PropertyCandidate>
    >();
    type SeenClaimValue = Readonly<{
      operator: SemanticClaim["operator"];
      valueType: string;
      serialized: string;
    }>;
    const seenValuesBySlot = new Map<string, SeenClaimValue[]>();
    let alignedAny = false;

    const claimValueInfo = (meta: StrictCandidateMeta): SeenClaimValue => ({
      operator: meta.operator,
      valueType: Array.isArray(meta.value) ? "set" : typeof meta.value,
      serialized: JSON.stringify(meta.value),
    });
    const conflictsWithSeen = (
      subjectKey: string,
      propertyKey: string,
      incoming: SeenClaimValue,
    ): boolean => {
      const existingList = seenValuesBySlot.get(
        `${subjectKey}::${propertyKey}`,
      );
      if (!existingList || existingList.length === 0) return false;
      for (const prev of existingList) {
        if (prev.valueType !== incoming.valueType) return true;
        if (
          (prev.operator === "eq" ||
            incoming.operator === "eq" ||
            prev.operator === "bool" ||
            prev.operator === "polarity") &&
          prev.operator === incoming.operator &&
          prev.serialized !== incoming.serialized
        ) {
          return true;
        }
      }
      return false;
    };

    const KNOWN_TWO_CHAR_ABBREVS: Readonly<Record<string, string>> = {
      db: "database",
      ws: "websocket",
      fs: "filesystem",
      tz: "timezone",
      bg: "background",
      fg: "foreground",
      id: "identifier",
    };
    const isOrderedSubseqAbbrev = (
      shortTok: string,
      longTok: string,
    ): boolean => {
      if (shortTok.length >= longTok.length || shortTok[0] !== longTok[0]) {
        return false;
      }
      if (shortTok.length < 3) {
        return KNOWN_TWO_CHAR_ABBREVS[shortTok] === longTok;
      }
      if (longTok.startsWith(shortTok)) return true;
      if (shortTok.length > 4 || /[aeiou]/.test(shortTok.slice(1))) {
        return false;
      }
      let si = 0;
      for (let li = 0; li < longTok.length && si < shortTok.length; li++) {
        if (longTok[li] === shortTok[si]) si++;
      }
      return si === shortTok.length;
    };
    const matchesAbbrev = (u: string, pool: readonly string[]): boolean =>
      pool.some(
        (v) => isOrderedSubseqAbbrev(u, v) || isOrderedSubseqAbbrev(v, u),
      );
    const componentTokenList = (subjectKey: string): string[] => {
      const dotIdx = subjectKey.indexOf(".");
      return dotIdx > 0 ? vocabularyTokens(subjectKey.slice(0, dotIdx)) : [];
    };
    const areComponentsCompatible = (keyA: string, keyB: string): boolean => {
      const compA = componentTokenList(keyA);
      const compB = componentTokenList(keyB);
      if (compA.length === 0 || compB.length === 0) {
        return compA.length === compB.length;
      }
      return compA.some((u) => compB.includes(u) || matchesAbbrev(u, compB));
    };
    const aspectTokenSet = (subjectKey: string): Set<string> => {
      const dotIdx = subjectKey.indexOf(".");
      const aspect = dotIdx >= 0 ? subjectKey.slice(dotIdx + 1) : subjectKey;
      return new Set(vocabularyTokens(aspect));
    };
    const allKnownSubjectKeys = new Set<string>(seenVocabulary.keys());
    for (let idx = 0; idx < nextCandidates.length; idx++) {
      const preMeta = readStrictCandidateMeta(
        nextCandidates[idx] as Candidate,
        idx,
      );
      if (preMeta) allKnownSubjectKeys.add(preMeta.subjectKey);
    }
    const areAspectsMergeCompatible = (
      proposedKey: string,
      targetKey: string,
    ): boolean => {
      if (
        proposedKey.startsWith(`${targetKey}.`) ||
        targetKey.startsWith(`${proposedKey}.`) ||
        !areComponentsCompatible(proposedKey, targetKey)
      ) {
        return false;
      }
      const a = aspectTokenSet(proposedKey);
      const b = aspectTokenSet(targetKey);
      const hasShared = [...a].some((tok) => b.has(tok));
      if (!hasShared) return false;
      const onlyA = [...a].filter((tok) => !b.has(tok));
      const onlyB = [...b].filter((tok) => !a.has(tok));
      if (onlyA.length === 0 || onlyB.length === 0) {
        const core = onlyA.length === 0 ? a : b;
        for (const otherKey of allKnownSubjectKeys) {
          if (otherKey === proposedKey || otherKey === targetKey) continue;
          if (!areComponentsCompatible(proposedKey, otherKey)) continue;
          const c = aspectTokenSet(otherKey);
          if ([...core].every((tok) => c.has(tok))) return false;
        }
        return true;
      }
      return (
        onlyA.every((u) => matchesAbbrev(u, onlyB)) &&
        onlyB.every((v) => matchesAbbrev(v, onlyA))
      );
    };

    for (let idx = 0; idx < nextCandidates.length; idx++) {
      const meta = readStrictCandidateMeta(
        nextCandidates[idx] as Candidate,
        idx,
      );
      if (!meta) continue;

      let chosenSubject = meta.subjectKey;
      let chosenProperty = meta.propertyKey;
      const incomingVal = claimValueInfo(meta);
      const extraEvidence: string[] = [];

      if (hasVocab && !seenVocabulary.has(chosenSubject)) {
        const vocabPool = [...seenVocabulary.values()].filter((s) =>
          areAspectsMergeCompatible(chosenSubject, s.subjectKey),
        );
        const existingSubjCandidates: SubjectCandidate[] =
          vocabPool.length > 0
            ? rankSubjectCandidates(meta.candidate.title, vocabPool, {
                limit: 8,
              })
            : [];

        if (existingSubjCandidates.length > 0) {
          const ranked = await composeSubjectRanking(
            vocabRes,
            {
              clauses: [
                {
                  claimKey: meta.candidate.candidateId,
                  text: meta.candidate.title,
                  proposedSubjectKey: chosenSubject,
                  candidates: existingSubjCandidates,
                },
              ],
            },
            { operationName: BOOTSTRAP_OPERATION },
          );
          const decision = ranked.results[0];
          if (
            decision &&
            decision.choice !== NEW_SUBJECT_CHOICE &&
            !conflictsWithSeen(decision.choice, chosenProperty, incomingVal)
          ) {
            diagnostics.push(
              `offline-subject-aligned: ${meta.candidate.candidateId} converged subject ${chosenSubject} -> ${decision.choice} (confidence ${decision.confidence.toFixed(2)}).`,
            );
            extraEvidence.push(
              `offline_subject_aligned:${chosenSubject}->${decision.choice}`,
            );
            chosenSubject = decision.choice;
          }
        }
      }

      let vocabEntry = seenVocabulary.get(chosenSubject);
      if (!vocabEntry) {
        vocabEntry = {
          subjectKey: chosenSubject,
          title: chosenSubject,
          requirements: [],
        };
        seenVocabulary.set(chosenSubject, vocabEntry);
      }
      vocabEntry.requirements.push({
        id: String(meta.reqStep.id ?? meta.candidate.candidateId),
        title: meta.candidate.title,
      });

      const propProps = meta.propStep.properties as Record<string, unknown>;
      const dim = inferPropertyValueDimension(
        propProps.unit as string | undefined,
        propProps.value_type as string | undefined,
      );
      let propPool = seenPropertiesBySubject.get(chosenSubject);
      if (!propPool) {
        propPool = new Map<string, PropertyCandidate>();
        seenPropertiesBySubject.set(chosenSubject, propPool);
      }
      if (hasProp && !propPool.has(chosenProperty)) {
        const existingPropCandidates = [...propPool.values()];
        if (existingPropCandidates.length > 0) {
          const propRanked = await composePropertyRanking(
            propRes,
            {
              clauses: [
                {
                  claimKey: meta.candidate.candidateId,
                  text: meta.candidate.title,
                  subjectKey: chosenSubject,
                  proposedPropertyKey: chosenProperty,
                  ...(dim !== "unknown" ? { valueDimension: dim } : {}),
                  candidates: existingPropCandidates,
                },
              ],
            },
            { operationName: BOOTSTRAP_OPERATION },
          );
          const propDecision = propRanked.results[0];
          if (
            propDecision &&
            propDecision.choice !== NEW_PROPERTY_CHOICE &&
            !(
              chosenSubject !== meta.subjectKey &&
              conflictsWithSeen(chosenSubject, propDecision.choice, incomingVal)
            )
          ) {
            diagnostics.push(
              `offline-property-aligned: ${meta.candidate.candidateId} converged property ${chosenProperty} -> ${propDecision.choice} on ${chosenSubject} (confidence ${propDecision.confidence.toFixed(2)}).`,
            );
            extraEvidence.push(
              `offline_property_aligned:${chosenProperty}->${propDecision.choice}`,
            );
            chosenProperty = propDecision.choice;
          }
        }
      }

      if (!propPool.has(chosenProperty)) {
        propPool.set(chosenProperty, {
          propertyKey: chosenProperty,
          ...(dim !== "unknown" ? { valueDimension: dim } : {}),
          sampleText: meta.candidate.title,
        });
      }
      const slotKey = `${chosenSubject}::${chosenProperty}`;
      let slotVals = seenValuesBySlot.get(slotKey);
      if (!slotVals) {
        slotVals = [];
        seenValuesBySlot.set(slotKey, slotVals);
      }
      slotVals.push(incomingVal);

      if (
        chosenSubject !== meta.subjectKey ||
        chosenProperty !== meta.propertyKey
      ) {
        nextCandidates[idx] = rebuildAlignedCandidate(
          meta,
          chosenSubject,
          chosenProperty,
          extraEvidence,
        );
        alignedAny = true;
      }
    }

    if (alignedAny) {
      const shared = shareSubjectFacts(nextCandidates);
      nextCandidates.splice(0, nextCandidates.length, ...shared.candidates);
      diagnostics.push(...shared.diagnostics);
    }
  }

  // 3. Offline onboarding harvester: non-modal doc spans, code invariants, and symbol/test traceability hints
  const harvestedBuiltCandidates: Candidate[] = [];
  const harvestedBuiltSignals: SourceOnlySignal[] = [];

  if (hasOnboard && input.evidence && input.evidence.length > 0) {
    const extracted = extractHarvestInputs(
      input.evidence,
      input.includeGenericMarkdown ?? true,
    );
    const existingReqIds = new Set(input.existingRequirements.map((r) => r.id));
    const candidateIndexByKey = new Map<string, number>();
    const requirementTargets: OnboardingRequirementTarget[] = [];
    for (let idx = 0; idx < nextCandidates.length; idx++) {
      const cand = nextCandidates[idx] as Candidate;
      if (cand.entityType !== "req") continue;
      if (candidateIndexByKey.has(cand.candidateId)) continue;
      let alreadyExists = false;
      for (const step of cand.applyPlan) {
        if (existingReqIds.has(String(step.id))) alreadyExists = true;
      }
      if (alreadyExists) continue;
      candidateIndexByKey.set(cand.candidateId, idx);
      const meta = readStrictCandidateMeta(cand, idx);
      requirementTargets.push({
        requirementKey: cand.candidateId,
        statement: cand.title,
        ...(meta ? { subjectKey: meta.subjectKey } : {}),
      });
    }

    if (
      extracted.docSpans.length > 0 ||
      extracted.symbols.length > 0 ||
      extracted.testBlocks.length > 0
    ) {
      const harvested = await composeOnboardingHarvest(
        onboardRes,
        {
          docSpans: extracted.docSpans,
          symbols: extracted.symbols,
          testBlocks: extracted.testBlocks,
          requirementTargets,
        },
        { operationName: BOOTSTRAP_OPERATION },
      );

      const docSpanByKey = new Map(
        extracted.docSpans.map((s) => [s.spanKey, s]),
      );
      for (const decision of harvested.result.docDecisions) {
        const span = docSpanByKey.get(decision.spanKey);
        if (!span) continue;
        const sourcePath =
          extracted.docSourcePaths.get(decision.spanKey) ?? span.path;
        if (
          (decision.kind === "observation" ||
            decision.kind === "open_question") &&
          decision.confidence >= DOC_OBSERVATION_CONFIDENCE_FLOOR
        ) {
          harvestedBuiltCandidates.push(
            buildHarvestedDocFactCandidate(
              span,
              sourcePath,
              decision.kind,
              decision.confidence,
            ),
          );
        } else if (
          decision.kind === "normative_intent" &&
          decision.confidence >= DOC_INTENT_CONFIDENCE_FLOOR
        ) {
          harvestedBuiltSignals.push({
            kind: "req",
            title: `Author requirement: ${span.text}`,
            claimStatement: span.text,
            sourcePath: `${span.path}#L${span.line}`,
            confidence: Number(decision.confidence.toFixed(2)),
            evidence: [`harvested_doc_intent:${span.path}#L${span.line}`],
          });
          diagnostics.push(
            `Harvested non-modal intent at ${span.path}#L${span.line} (confidence ${decision.confidence.toFixed(2)}): ${span.text}`,
          );
        }
      }

      const symbolByKey = new Map(
        extracted.symbols.map((s) => [s.symbolKey, s]),
      );
      for (const decision of harvested.result.symbolDecisions) {
        const sym = symbolByKey.get(decision.symbolKey);
        if (!sym) continue;
        if (
          decision.matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE &&
          decision.confidence >= CROSS_MODAL_MATCH_CONFIDENCE_FLOOR
        ) {
          const targetIdx = candidateIndexByKey.get(
            decision.matchedRequirementKey,
          );
          if (targetIdx !== undefined) {
            const target = nextCandidates[targetIdx] as Candidate;
            nextCandidates[targetIdx] = {
              ...target,
              evidence: [
                ...target.evidence,
                `suggested_implements:${sym.path}::${sym.name}`,
                `symbol_role:${sym.path}::${sym.name}=${decision.role}`,
              ],
            };
          }
        } else if (
          decision.role === "config_invariant" &&
          decision.matchedRequirementKey === ONBOARDING_NO_MATCH_CHOICE &&
          decision.confidence >= CODE_INVARIANT_CONFIDENCE_FLOOR &&
          !looksLikeCredentialSymbol(sym.name, sym.signature)
        ) {
          const sourcePath =
            extracted.symbolSourcePaths.get(decision.symbolKey) ?? sym.path;
          harvestedBuiltCandidates.push(
            buildCodeInvariantCandidate(
              sym,
              sourcePath,
              extracted.symbolLines.get(decision.symbolKey),
              decision.confidence,
            ),
          );
        }
      }

      const testByKey = new Map(
        extracted.testBlocks.map((t) => [t.testKey, t]),
      );
      for (const decision of harvested.result.testDecisions) {
        const test = testByKey.get(decision.testKey);
        if (!test) continue;
        if (
          decision.matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE &&
          decision.confidence >= CROSS_MODAL_MATCH_CONFIDENCE_FLOOR
        ) {
          const targetIdx = candidateIndexByKey.get(
            decision.matchedRequirementKey,
          );
          if (targetIdx !== undefined) {
            const target = nextCandidates[targetIdx] as Candidate;
            nextCandidates[targetIdx] = {
              ...target,
              evidence: [
                ...target.evidence,
                `suggested_test:${test.path}#L${test.line}`,
              ],
            };
          }
        }
      }
    }
  }

  // 4. Enrich unplanned requirement sourceOnlySignals (including harvested doc intents) with offline semantic lane & 78-schema ontology hints
  const nextBuiltSignals = [...input.builtSignals, ...harvestedBuiltSignals];
  const builtSigLen = nextBuiltSignals.length;
  const allSignals = [...nextBuiltSignals, ...input.claimedSignals];

  if ((hasClass || hasOnto) && allSignals.length > 0) {
    const reqSignalIndices = allSignals
      .map((sig, i) => ({ sig, i }))
      .filter(({ sig }) => sig.kind === "req");

    if (hasClass && reqSignalIndices.length > 0) {
      const classified = await composeSemanticClassification(
        classRes,
        {
          propositions: reqSignalIndices.map(({ sig, i }) => ({
            claimKey: `sig:${i}`,
            statement: sig.claimStatement ?? sig.title,
            normative: true,
          })),
        },
        { operationName: BOOTSTRAP_OPERATION },
      );
      for (const decision of classified.decisions) {
        if (decision.lane === "none") continue;
        const idx = Number(decision.claimKey.slice("sig:".length));
        const current = allSignals[idx];
        if (current) {
          allSignals[idx] = {
            ...current,
            evidence: [...current.evidence, `semantic_lane:${decision.lane}`],
          };
          diagnostics.push(
            `Offline semantic lane at ${current.sourcePath}: ${decision.lane} (confidence ${decision.confidence.toFixed(2)}).`,
          );
        }
      }
    }

    if (hasOnto && reqSignalIndices.length > 0) {
      const filteredOnto = filterResolutionForOperation(
        ontoRes,
        BOOTSTRAP_OPERATION,
      );
      for (const { sig, i } of reqSignalIndices) {
        const statement = sig.claimStatement ?? sig.title;
        const matched = composeOntologyMatches(filteredOnto, {
          claimKey: `sig:${i}`,
          statement,
          normative: true,
        });
        const top = matched.canonical[0];
        if (top) {
          const current = allSignals[i] as SourceOnlySignal;
          const hint = `${top.schemaId}(${top.arguments.join(",")})`;
          allSignals[i] = {
            ...current,
            evidence: [...current.evidence, `suggested_schema:${hint}`],
          };
          diagnostics.push(
            `Offline predicate schema hint at ${current.sourcePath}: ${hint}.`,
          );
        }
      }
    }
  }

  return {
    builtCandidates: [
      ...nextCandidates.slice(0, builtLen),
      ...harvestedBuiltCandidates,
    ],
    claimedCandidates: nextCandidates.slice(builtLen),
    builtSignals: allSignals.slice(0, builtSigLen),
    claimedSignals: allSignals.slice(builtSigLen),
    diagnostics,
  };
}
