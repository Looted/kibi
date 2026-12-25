import type { LogicRuleIR } from "../../logic/ir.js";
import type { ProviderNotConsulted } from "../../plugins/provider-consultation.js";
import type {
  SemanticClaim,
  StrictWriteSet,
} from "../../public/check-types.js";
import type { VocabularyAlignmentOutcome } from "./vocabulary-alignment.js";

export type ModelRequirementArgs = Readonly<Record<string, unknown>> & {
  readonly text: string;
  readonly source?: string;
  readonly sourceFiles?: string[];
  readonly confidence?: number;
  readonly subjectKey?: string;
  readonly propertyKey?: string;
  readonly operator?: SemanticClaim["operator"];
  /** A list of strings is a set value (operators eq, includes, subset_of, excludes). */
  readonly value?: string | number | boolean | readonly string[];
  readonly provenance?: string;
  /** Existing requirement claim manifest. Returned req updates merge this list. */
  readonly existingLogicClaims?: readonly string[];
  readonly logic?: LogicRuleIR;
  readonly claimKey?: string;
  readonly claimText?: string;
  readonly requirementId?: string;
};

export interface ExtractedRequirementClaim {
  claim: SemanticClaim;
  extractionMode: "provided" | "heuristic" | "fallback";
  extractionWarnings: string[];
}

export interface ModelRequirementResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: {
    statement: string;
    claimKey: string;
    logicClaims: string[];
    source: string;
    sourceFiles: string[];
    claim: SemanticClaim;
    writeSet: StrictWriteSet;
    applyPlan: Array<Record<string, unknown>>;
    isStrict: boolean;
    confidence: number;
    extractionMode: "provided" | "heuristic" | "fallback";
    extractionWarnings: string[];
    /** Activated external providers that gave no answer, and why. */
    notConsulted?: readonly ProviderNotConsulted[];
    warnings: Array<{
      kind: string;
      message: string;
      nextAction: string;
    }>;
    migrationWarning: string | null;
    /** Subject reuse decision and possible-duplicate review candidates. */
    vocabularyAlignment?: Omit<VocabularyAlignmentOutcome, "notConsulted"> & {
      readonly reviewPlan: Array<Record<string, unknown>>;
    };
    logic?: {
      readonly semanticKey: string;
      readonly claimKey: string;
      readonly claimText: string;
      readonly renderedProlog: string;
      readonly normalized: LogicRuleIR;
    };
  };
  applyPlan: Array<Record<string, unknown>>;
  writeSet: StrictWriteSet;
  migrationWarning: string | null;
}
