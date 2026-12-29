/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import path from "node:path";
import {
  type SubjectVocabularyEntry,
  rankSubjectCandidates,
} from "@getkibi/plugin-builtin";
import {
  type ClaimComparisonPair,
  NEW_PROPERTY_CHOICE,
  NEW_SUBJECT_CHOICE,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PropertyCandidate,
  type PropertyValueDimension,
  type SubjectCandidate,
} from "@getkibi/plugin-sdk";
import { composePropertyRanking } from "../../plugins/compose-property-alignment.js";
import { publicCapabilityStamp } from "../../plugins/compose-semantic-classifier.js";
import {
  type VocabularyAlignmentDiagnostic,
  composeClaimComparison,
  composeSubjectRanking,
} from "../../plugins/compose-vocabulary-alignment.js";
import {
  type ProviderNotConsulted,
  mergeNotConsulted,
  providersNotRun,
} from "../../plugins/provider-consultation.js";
import {
  type CapabilityRegistry,
  createCapabilityRegistry,
} from "../../plugins/registry.js";
import { createShadowLog } from "../../plugins/shadow-log.js";
import { resolveKbPlPath } from "../../prolog.js";
import { toPrologAtom, useCoreModuleGoal } from "../../prolog/codec.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";

/** Operation name used for the external-provider allowlist. */
const OPERATION_NAME = "kb_model_requirement";

export type SubjectResolution = Readonly<{
  /** reuse_existing: the plan links the existing subject fact. */
  decision: "reuse_existing" | "declare_new";
  subjectKey: string;
  /** Existing subject fact linked via constrains when reusing. */
  existingFactId: string | null;
  confidence: number;
  candidates: readonly SubjectCandidate[];
}>;

export type RedundancyCandidate = Readonly<{
  factId: string;
  subjectKey: string;
  requirementIds: readonly string[];
  claimText: string;
  signature: string;
  confidence: number;
}>;

type PropertyResolution = Readonly<{
  /** reuse_existing: aligns the proposed property key onto an existing key. */
  decision: "reuse_existing" | "declare_new";
  propertyKey: string;
  confidence: number;
  candidates: readonly PropertyCandidate[];
}>;

export type VocabularyAlignmentOutcome = Readonly<{
  subject: SubjectResolution;
  property?: PropertyResolution;
  redundancyCandidates: readonly RedundancyCandidate[];
  stamps: readonly ReturnType<typeof publicCapabilityStamp>[];
  fallbackUsed: boolean;
  diagnostics: readonly VocabularyAlignmentDiagnostic[];
  /** Reported beside the outcome, not inside vocabularyAlignment. */
  notConsulted?: readonly ProviderNotConsulted[];
}>;

type SubjectClaim = Readonly<{
  factId: string;
  subjectKey: string;
  propertyKey?: string;
  signature: string;
  claimText?: string;
  title?: string;
  requirements?: readonly string[];
}>;

type VocabularyEntryWithFact = SubjectVocabularyEntry & {
  factId: string;
  /** Rejected by subject-key-identity; never proposed for reuse. */
  reqDerived?: boolean;
};

function semanticQualityModulePath(): string {
  return path.join(path.dirname(resolveKbPlPath()), "semantic_quality.pl");
}

function parseJsonBinding(raw: string | undefined): unknown {
  if (raw === undefined || raw === "") return [];
  let parsed: unknown = JSON.parse(raw);
  if (typeof parsed === "string") parsed = JSON.parse(parsed);
  return parsed;
}

async function queryJson(prolog: PrologPort, goal: string): Promise<unknown> {
  const loadGoal = useCoreModuleGoal(semanticQualityModulePath());
  // call/1 defers module resolution until use_module has loaded the module;
  // a literal qualified goal is checked when the query is read.
  const result = await prolog.query(`(${loadGoal}, call(${goal}))`);
  if (!result.success) {
    throw new Error(
      `Vocabulary query failed: ${result.error ?? "unknown error"}`,
    );
  }
  return parseJsonBinding(result.bindings.Json);
}

export async function readSubjectVocabulary(
  prolog: PrologPort,
): Promise<VocabularyEntryWithFact[]> {
  const parsed = await queryJson(
    prolog,
    "semantic_quality:subject_vocabulary_json(Json)",
  );
  return Array.isArray(parsed) ? (parsed as VocabularyEntryWithFact[]) : [];
}

export async function readSubjectClaims(
  prolog: PrologPort,
  subjectKeys: readonly string[],
): Promise<SubjectClaim[]> {
  if (subjectKeys.length === 0) return [];
  const list = subjectKeys.map((key) => toPrologAtom(key)).join(",");
  const parsed = await queryJson(
    prolog,
    `semantic_quality:subject_claims_json([${list}], Json)`,
  );
  return Array.isArray(parsed) ? (parsed as SubjectClaim[]) : [];
}

/**
 * Keep an existing subject whose key equals the proposed key among the
 * candidates even when it ranks outside the top k, so the plan reuses it
 * instead of declaring a second subject fact with the same key.
 */
function withExactSubject(
  candidates: readonly SubjectCandidate[],
  vocabulary: readonly VocabularyEntryWithFact[],
  proposedSubjectKey: string,
): SubjectCandidate[] {
  if (candidates.some((c) => c.subjectKey === proposedSubjectKey)) {
    return [...candidates];
  }
  const exact = vocabulary.find(
    (entry) => entry.subjectKey === proposedSubjectKey,
  );
  if (exact === undefined) return [...candidates];
  return [
    ...candidates,
    {
      subjectKey: exact.subjectKey,
      score: 0,
      ...(exact.title !== undefined ? { title: exact.title } : {}),
    },
  ];
}

async function resolveRegistry(
  context: OperationContext,
): Promise<CapabilityRegistry> {
  if (context.ensurePlugins) return context.ensurePlugins();
  // Hosts without a plugin runtime get the builtin provider only.
  return createCapabilityRegistry({
    workspaceRoot: context.workspaceRoot,
    projectConfig: {},
  });
}

/**
 * Rank existing subjects for one modeled clause and look for possible
 * paraphrase duplicates among claims already on the chosen subject.
 *
 * The builtin ranker always runs; a configured kibi.vocabulary-alignment.v1
 * provider may refine the choice (replace / augment / shadow). The outcome is
 * modeling advice: exact duplicate detection stays with the deterministic
 * Prolog `domain-redundancy` check.
 */
function parsePrologPropertySignature(signature?: string): {
  readonly unit?: string | undefined;
  readonly valueType?: string | undefined;
} {
  if (!signature) return {};
  const trimmed = signature.trim();
  if (!trimmed.startsWith("property(") || !trimmed.endsWith(")")) return {};
  const args: string[] = [];
  let start = 0;
  let inQuote = false;
  for (const [i, ch] of [...trimmed].entries()) {
    if (ch === "'" && trimmed[i - 1] !== "\\") {
      inQuote = !inQuote;
    } else if (ch === "," && !inQuote) {
      args.push(trimmed.slice(start, i).replaceAll("'", ""));
      start = i + 1;
    }
  }
  args.push(trimmed.slice(start, -1).replaceAll("'", ""));
  return {
    valueType: args[3],
    unit: args[5],
  };
}

/** Infer coarse physical dimension from a unit, value type, or canonical signature. */
export function inferPropertyValueDimension(
  unit?: string,
  valueType?: string,
  signature?: string,
): PropertyValueDimension {
  const fromSig = parsePrologPropertySignature(signature);
  const rawUnit = unit ?? fromSig.unit;
  if (rawUnit) {
    const u = rawUnit.trim().toLowerCase();
    if (
      [
        "ms",
        "millisecond",
        "milliseconds",
        "s",
        "sec",
        "secs",
        "second",
        "seconds",
        "m",
        "min",
        "mins",
        "minute",
        "minutes",
        "h",
        "hr",
        "hrs",
        "hour",
        "hours",
        "d",
        "day",
        "days",
      ].includes(u)
    ) {
      return "seconds";
    }
    if (
      ["b", "byte", "bytes", "kb", "kib", "mb", "mib", "gb", "gib"].includes(u)
    ) {
      return "bytes";
    }
    if (["%", "percent", "percentage"].includes(u)) return "percent";
    if (
      [
        "rpm",
        "rps",
        "req/s",
        "req/min",
        "requests/min",
        "requests/minute",
      ].includes(u)
    ) {
      return "rate";
    }
  }
  if (signature) {
    const sig = signature.toLowerCase();
    if (sig.includes(",seconds)") || sig.includes(",'seconds')"))
      return "seconds";
    if (sig.includes(",bytes)") || sig.includes(",'bytes')")) return "bytes";
    if (sig.includes(",percent)") || sig.includes(",'percent')"))
      return "percent";
  }
  const rawVt = valueType ?? fromSig.valueType;
  if (rawVt) {
    const vt = rawVt.trim().toLowerCase();
    if (vt === "string") return "string";
    if (vt === "bool" || vt === "boolean") return "bool";
    if (vt === "int" || vt === "number") return "scalar";
  }
  return "unknown";
}

export async function alignRequirementVocabulary(
  context: OperationContext,
  clause: Readonly<{
    claimKey: string;
    statement: string;
    proposedSubjectKey: string;
    proposedPropertyKey?: string;
    valueDimension?: PropertyValueDimension;
  }>,
): Promise<VocabularyAlignmentOutcome | null> {
  const prolog = context.prolog;
  if (!prolog) return null;

  const vocabulary = (await readSubjectVocabulary(prolog)).filter(
    (entry) => entry.reqDerived !== true,
  );
  const candidates = withExactSubject(
    rankSubjectCandidates(clause.statement, vocabulary),
    vocabulary,
    clause.proposedSubjectKey,
  );
  const registry = await resolveRegistry(context);
  const shadowLog = createShadowLog(context, OPERATION_NAME);
  const logged = shadowLog ? { shadowLog } : {};
  const resolution = await registry.resolveVocabularyAlignment();

  const ranking = await composeSubjectRanking(
    resolution,
    {
      clauses: [
        {
          claimKey: clause.claimKey,
          text: clause.statement,
          proposedSubjectKey: clause.proposedSubjectKey,
          candidates,
        },
      ],
    },
    { operationName: OPERATION_NAME, ...logged },
  );
  const decision = ranking.results[0];
  const chosen =
    decision !== undefined && decision.choice !== NEW_SUBJECT_CHOICE
      ? vocabulary.find((entry) => entry.subjectKey === decision.choice)
      : undefined;
  const subject: SubjectResolution = chosen
    ? {
        decision: "reuse_existing",
        subjectKey: chosen.subjectKey,
        existingFactId: chosen.factId,
        // Only a decision can choose an existing subject.
        confidence: (decision as NonNullable<typeof decision>).confidence,
        candidates,
      }
    : {
        decision: "declare_new",
        subjectKey: clause.proposedSubjectKey,
        existingFactId: null,
        confidence: decision?.confidence ?? 1,
        candidates,
      };

  let redundancyCandidates: RedundancyCandidate[] = [];
  let comparison: Awaited<ReturnType<typeof composeClaimComparison>> | null =
    null;
  let property: PropertyResolution | undefined;
  let propertyRanking: Awaited<
    ReturnType<typeof composePropertyRanking>
  > | null = null;
  if (subject.decision === "reuse_existing") {
    const claims = await readSubjectClaims(prolog, [subject.subjectKey]);
    if (clause.proposedPropertyKey) {
      const seenProps = new Map<string, PropertyCandidate>();
      for (const claim of claims) {
        if (!claim.propertyKey || seenProps.has(claim.propertyKey)) continue;
        const dim = inferPropertyValueDimension(
          undefined,
          undefined,
          claim.signature,
        );
        const sample = claim.claimText || claim.title;
        seenProps.set(claim.propertyKey, {
          propertyKey: claim.propertyKey,
          ...(dim !== "unknown" ? { valueDimension: dim } : {}),
          ...(sample ? { sampleText: sample } : {}),
        });
      }
      const propCandidates = [...seenProps.values()];
      if (propCandidates.length > 0) {
        const propResolution = await registry.resolvePropertyAlignment();
        propertyRanking = await composePropertyRanking(
          propResolution,
          {
            clauses: [
              {
                claimKey: clause.claimKey,
                text: clause.statement,
                subjectKey: subject.subjectKey,
                proposedPropertyKey: clause.proposedPropertyKey,
                ...(clause.valueDimension
                  ? { valueDimension: clause.valueDimension }
                  : {}),
                candidates: propCandidates,
              },
            ],
          },
          { operationName: OPERATION_NAME, ...logged },
        );
        const propDecision = propertyRanking.results[0];
        if (
          propDecision !== undefined &&
          propDecision.choice !== NEW_PROPERTY_CHOICE
        ) {
          property = {
            decision: "reuse_existing",
            propertyKey: propDecision.choice,
            confidence: propDecision.confidence,
            candidates: propCandidates,
          };
        } else {
          property = {
            decision: "declare_new",
            propertyKey: clause.proposedPropertyKey,
            confidence: propDecision?.confidence ?? 1,
            candidates: propCandidates,
          };
        }
      }
    }
    const pairs: ClaimComparisonPair[] = claims.map((claim) => ({
      pairKey: claim.factId,
      sharedKey: subject.subjectKey,
      left: { claimText: clause.statement },
      right: {
        claimText: claim.claimText || claim.title || claim.factId,
        signature: claim.signature,
        factId: claim.factId,
      },
    }));
    comparison = await composeClaimComparison(
      resolution,
      { pairs },
      { operationName: OPERATION_NAME, ...logged },
    );
    const claimsById = new Map(claims.map((claim) => [claim.factId, claim]));
    redundancyCandidates = comparison.results.flatMap((judgment) => {
      // The composition rejects a judgment whose pairKey was not supplied.
      const claim = claimsById.get(judgment.pairKey) as SubjectClaim;
      if (!judgment.sameObligation) return [];
      return [
        {
          factId: claim.factId,
          subjectKey: claim.subjectKey,
          requirementIds: claim.requirements ?? [],
          claimText: claim.claimText || claim.title || "",
          signature: claim.signature,
          confidence: judgment.confidence,
        },
      ];
    });
  }

  const propertyNotRun =
    propertyRanking === null
      ? await providersNotRun(
          context.ensurePlugins,
          PROPERTY_ALIGNMENT_CAPABILITY_ID,
          subject.decision === "declare_new"
            ? "this clause declares a new subject, so there are no property keys to align with."
            : clause.proposedPropertyKey
              ? "the existing subject has no property keys to align with."
              : "this claim proposes no property key, so there was none to align.",
        )
      : [];
  const stamps = [
    ...ranking.stamps,
    ...(propertyRanking?.stamps ?? []),
    ...(comparison?.stamps ?? []),
  ].map(publicCapabilityStamp);

  return {
    subject,
    ...(property !== undefined ? { property } : {}),
    redundancyCandidates,
    stamps,
    fallbackUsed:
      ranking.fallbackUsed ||
      propertyRanking?.fallbackUsed === true ||
      comparison?.fallbackUsed === true,
    diagnostics: [
      ...ranking.diagnostics,
      ...(propertyRanking?.diagnostics ?? []),
      ...(comparison?.diagnostics ?? []),
    ],
    notConsulted: mergeNotConsulted(
      [
        ...ranking.notConsulted,
        ...propertyNotRun,
        ...(propertyRanking?.notConsulted ?? []),
        ...(comparison?.notConsulted ?? []),
      ],
      stamps,
    ),
  };
}
