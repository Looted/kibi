import {
  type HarvestOnboardingInput,
  type HarvestOnboardingResult,
  type HarvestedDocSpanKind,
  type HarvestedSymbolRole,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingDocDecision,
  type OnboardingHarvesterV1,
  type OnboardingRequirementTarget,
  type OnboardingSymbolDecision,
  type OnboardingTestDecision,
} from "@getkibi/plugin-sdk";

const MODAL_RE = /\b(?:must|shall|should)\b/i;
const QUESTION_RE = /\?$|^(?:todo|tbd|fixme)\b/i;
const RATIONALE_RE = /^(?:why|rationale|motivation|reason):/i;
const UPPER_SNAKE_RE = /^[A-Z][A-Z0-9_]{2,}$/;
const NUMERIC_LITERAL_RE = /=\s?\d/;
const WIRING_RE =
  /\b(?:register|router|routes|bootstrap|main|index|setup|bind|wire|mount)\b/i;

function subwords(text: string): string[] {
  const lower = text
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
  const out: string[] = [];
  for (const m of lower.matchAll(/[a-z0-9]+/g)) {
    const tok = m[0];
    if (tok && tok.length >= 3) out.push(tok);
  }
  return out;
}

function exactTokenMatch(
  sourceText: string,
  targets: readonly OnboardingRequirementTarget[] | undefined,
): { readonly key: string; readonly confidence: number } {
  const src = new Set(subwords(sourceText));
  if (!targets) {
    return { key: ONBOARDING_NO_MATCH_CHOICE, confidence: 0 };
  }
  let bestKey: string = ONBOARDING_NO_MATCH_CHOICE;
  let bestScore = 0;
  for (const target of targets) {
    const reqTokens = new Set(subwords(target.statement));
    if (target.subjectKey) {
      for (const tok of subwords(target.subjectKey)) reqTokens.add(tok);
    }
    let hits = 0;
    for (const tok of src) {
      if (reqTokens.has(tok)) hits++;
    }
    const containment = hits / src.size;
    if (containment >= 0.75 && containment > bestScore) {
      bestScore = containment;
      bestKey = target.requirementKey;
    }
  }
  return {
    key: bestKey,
    confidence: bestScore,
  };
}

/**
 * Deterministic offline builtin baseline for kibi.onboarding-harvester.v1.
 */
export class BuiltinOnboardingHarvester implements OnboardingHarvesterV1 {
  readonly id = "kibi-plugin-builtin.onboarding-harvester";

  harvest(input: HarvestOnboardingInput): HarvestOnboardingResult {
    const docDecisions: OnboardingDocDecision[] = (input.docSpans ?? []).map(
      (span) => {
        const text = span.text.trim();
        let kind: HarvestedDocSpanKind = "ignore";
        let confidence = 0;
        if (QUESTION_RE.test(text)) {
          kind = "open_question";
          confidence = 1;
        } else if (RATIONALE_RE.test(text)) {
          kind = "rationale";
          confidence = 1;
        } else if (MODAL_RE.test(text)) {
          kind = "normative_intent";
          confidence = 1;
        }
        return { spanKey: span.spanKey, kind, confidence };
      },
    );

    const symbolDecisions: OnboardingSymbolDecision[] = (
      input.symbols ?? []
    ).map((sym) => {
      const k = sym.kind.trim().toLowerCase();
      let role: HarvestedSymbolRole = "behavioral";
      if (k === "type" || k === "interface" || k === "enum") {
        role = "type_only";
      } else if (
        UPPER_SNAKE_RE.test(sym.name.trim()) &&
        NUMERIC_LITERAL_RE.test(sym.signature)
      ) {
        role = "config_invariant";
      } else if (WIRING_RE.test(subwords(sym.name).join(" "))) {
        role = "wiring";
      }
      const match =
        role === "type_only" || role === "wiring"
          ? { key: ONBOARDING_NO_MATCH_CHOICE, confidence: 1 }
          : exactTokenMatch(
              `${sym.name} ${sym.path}`,
              input.requirementTargets,
            );
      return {
        symbolKey: sym.symbolKey,
        role,
        matchedRequirementKey: match.key,
        confidence: match.confidence || 0.5,
      };
    });

    const testDecisions: OnboardingTestDecision[] = (
      input.testBlocks ?? []
    ).map((test) => {
      const match = exactTokenMatch(
        test.suiteTitle
          ? `${test.suiteTitle} ${test.testTitle}`
          : test.testTitle,
        input.requirementTargets,
      );
      return {
        testKey: test.testKey,
        matchedRequirementKey: match.key,
        confidence: match.confidence,
      };
    });

    return { docDecisions, symbolDecisions, testDecisions };
  }
}

export function createBuiltinOnboardingHarvester(): BuiltinOnboardingHarvester {
  return new BuiltinOnboardingHarvester();
}
