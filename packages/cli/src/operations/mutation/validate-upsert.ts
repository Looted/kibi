import { KbRejection, codedErrorOf } from "../../cli-errors.js";
import { assertNoCredentialValue } from "../../credential-values.js";
import { escapeAtom } from "../../prolog/codec.js";
import {
  settledInput,
  withReadings,
} from "../../public/operations/input-forms.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";
import type { OperationResult } from "../../public/operations/types.js";
import { entityIdStyleWarnings } from "../../utils/entity-id-style.js";
import {
  assertBatchPayload,
  isBatchUpsert,
  planBatchRemovals,
  previewBatchContradictions,
  stagePlannedFacts,
} from "./batch-upsert.js";
import {
  entityContextWarnings,
  upsertDocumentBody,
} from "./context-warning.js";
import {
  buildUpsertContradictionPreviewGoal,
  upsertFailure,
} from "./contradictions.js";
import { withDerivedFactFields } from "./derived-fields.js";
import { quantityWarnings } from "./quantity-warnings.js";
import { validateRelationshipSources } from "./relationships.js";
import {
  siblingRequirements,
  siblingStepsText,
} from "./sibling-requirements.js";
import { canonicalSourcePath, renderSourceWrite } from "./source-authoring.js";
import { subjectLayerWarnings } from "./subject-warnings.js";
import { validateSymbolGranularity } from "./symbol-granularity.js";
import type {
  RelationshipInput,
  UpsertInput,
  ValidateUpsertPayload,
} from "./types.js";
import { normalizeUpsertInput } from "./upsert-input.js";
import {
  type UpsertSemanticAnalysis,
  analyzeUpsertSemantics,
  sourceWriteScope,
  validateAppendOnlyProofReceipts,
  validateUpsertForCommit,
} from "./upsert.js";
import { validateUpsertInput } from "./validation.js";
import { symbolCoverageWarnings } from "./warnings.js";

async function entityExists(prolog: PrologPort, id: string): Promise<boolean> {
  const result = await prolog.query(
    `once(kb_entity('${escapeAtom(id)}', _Type, _Props))`,
  );
  return result.success;
}

/**
 * The authored document a real kb_upsert would update, resolved and rendered
 * with the write's own rules (sourceWriteScope and renderSourceWrite) but
 * never written. A path or format the write would refuse
 * (DOCUMENT_PATH_REQUIRED, SOURCE_PATH_INVALID, SOURCE_FORMAT_UNSUPPORTED)
 * throws the write's own error. The preview entity's `source` is the runtime
 * marker, so the returned path lets the context warning judge the existing
 * body the write preserves. Undefined when the write would not touch a
 * document.
 */
async function previewSourceWrite(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  context: OperationContext,
): Promise<string | undefined> {
  const scope = await sourceWriteScope(input, context);
  if (scope === null) return undefined;
  // sourceWriteScope returns a scope only for a runtime with a filesystem.
  const { relative } = await renderSourceWrite(
    input,
    entity,
    scope.existing,
    context as OperationContext & {
      readonly fs: NonNullable<OperationContext["fs"]>;
    },
  );
  return relative;
}

/**
 * Without a store there is no write either: only locate the document the
 * write would update, for the context warning. Undefined when the runtime
 * writes no document or the document cannot be located.
 */
function locateSourceDocument(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  context: OperationContext,
): string | undefined {
  if (context.fs === undefined || context.sourceFirst === false)
    return undefined;
  try {
    return canonicalSourcePath(context, input, entity);
  } catch {
    // A document the write could not locate gets no target path.
  }
  return undefined;
}

/**
 * The commit goal's own refusal rules, run against a staged and rolled-back
 * copy of the store for every entity type: a relationship whose endpoint
 * does not exist, an invalid relationship direction, a symbol mixing
 * executable_for with implements/covered_by, and the requirement
 * contradiction check (only a `req` commit runs it, and
 * `_skipContradictionCheck` skips it at commit and here alike). A refusal
 * carries the same message the commit would raise.
 */
async function previewCommit(
  prolog: PrologPort,
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  relationships: readonly RelationshipInput[],
): Promise<void> {
  const preview = await prolog.query(
    buildUpsertContradictionPreviewGoal({
      entity,
      relationships,
      skipContradictionCheck: input._skipContradictionCheck === true,
    }),
  );
  if (!preview.success) {
    throw upsertFailure(input.id, preview.error, preview.errorRecord);
  }
}

/** What a dry run validated, and the warnings only a store can tell. */
type DryRunValidation = Readonly<{
  entity: Readonly<Record<string, unknown>>;
  semantic: UpsertSemanticAnalysis;
  targetPath: string | undefined;
  storeWarnings: readonly string[];
  /** The inventory contract the server filled in, as the write reports it. */
  inventoryApplied?: ValidateUpsertPayload["inventoryApplied"] | undefined;
  /** The values Kibi computed itself, as the write reports them. */
  derivedFields?: ValidateUpsertPayload["derivedFields"] | undefined;
  /** The planned facts staged ahead of the payload, and the batch's what-if. */
  staged:
    | Readonly<{
        stagedFacts: readonly string[];
        whatIf: NonNullable<ValidateUpsertPayload["whatIf"]>;
        removedRelationships?: NonNullable<
          ValidateUpsertPayload["removedRelationships"]
        >;
      }>
    | undefined;
}>;

/**
 * The validation chain for a runtime without a store: everything that does
 * not need to read the KB.
 */
async function validateWithoutStore(
  input: UpsertInput,
  context: OperationContext,
): Promise<DryRunValidation> {
  if (input.plannedFacts !== undefined)
    throw new Error(
      "plannedFacts needs a KB store: the planned facts are staged against the current KB",
    );
  if (isBatchUpsert(input))
    throw new Error(
      "removeRelationships needs a KB store: the relationships are read from the current KB",
    );
  const derivedFact = withDerivedFactFields(input);
  const validated = validateUpsertInput(derivedFact.input, context.clock());
  await validateAppendOnlyProofReceipts(validated.entity, context);
  validateRelationshipSources(input.id, validated.relationships);
  await validateSymbolGranularity(
    validated.entity,
    validated.relationships,
    context,
  );
  const semantic = analyzeUpsertSemantics({
    ...derivedFact.input,
    relationships: validated.relationships,
  });
  return {
    entity: validated.entity,
    semantic,
    targetPath: locateSourceDocument(input, validated.entity, context),
    storeWarnings: [],
    ...(derivedFact.derived.length > 0
      ? { derivedFields: derivedFact.derived }
      : {}),
    staged: undefined,
  };
}

/**
 * The validation chain for a runtime with a store: validateUpsertForCommit,
 * the exact validation a real kb_upsert runs before its first write, then
 * the document render and the commit goal's own refusals.
 */
async function validateWithStore(
  input: UpsertInput,
  context: OperationContext,
  prolog: PrologPort,
): Promise<DryRunValidation> {
  assertBatchPayload(input);
  const facts = await stagePlannedFacts(input, context);
  const result = await validateUpsertForCommit(
    input,
    context,
    facts === null ? {} : { staged: facts.staged },
  );
  const { entity, relationships } = result.validated;
  const removal = await planBatchRemovals(input, context, [
    ...relationships,
    ...(facts?.steps ?? []).flatMap((step) => step.relationships),
  ]);
  // The write publishes the authored document before its commit goal;
  // render it (without writing) in the same order, so a source refusal
  // surfaces here exactly as the write raises it.
  const targetPath = await previewSourceWrite(input, entity, context);
  // The commit goal refuses missing relationship endpoints, mixed symbol
  // roles and requirement contradictions after the validations above; a dry
  // run previews that goal as well, so "valid" means the commit would not
  // refuse the write.
  const batch = facts !== null || removal !== null;
  if (!batch) await previewCommit(prolog, input, entity, relationships);
  const staged = !batch
    ? undefined
    : {
        stagedFacts: [...(facts?.staged.entities.keys() ?? [])],
        whatIf: await previewBatchContradictions(
          prolog,
          input,
          entity,
          relationships,
          facts,
          removal,
        ),
        ...(removal !== null
          ? { removedRelationships: [...removal.preflight] }
          : {}),
      };
  // Style warnings apply only to entities this upsert would create, so the
  // existence read happens only when the ID actually has a style issue.
  const candidateIdStyleWarnings = entityIdStyleWarnings({
    id: input.id,
    sourcePath: typeof entity.source === "string" ? entity.source : undefined,
  });
  const idStyleWarnings =
    candidateIdStyleWarnings.length > 0 &&
    !(await entityExists(prolog, input.id))
      ? candidateIdStyleWarnings
      : [];
  // The same symbol-coverage warning the write returns, so the dry run
  // tells the agent before the write that kb_check will flag it.
  const coverageWarnings = await symbolCoverageWarnings(
    prolog,
    relationships,
    input.type,
    input.id,
  );
  return {
    entity,
    semantic: result.semantic,
    targetPath,
    storeWarnings: [...coverageWarnings, ...idStyleWarnings],
    // The payload leaves an undefined list out.
    inventoryApplied: result.inventoryApplied,
    ...(result.derivedFields !== undefined || (facts?.derived.length ?? 0) > 0
      ? {
          derivedFields: [
            ...(result.derivedFields ?? []),
            ...(facts?.derived ?? []),
          ],
        }
      : {}),
    staged,
  };
}

function isModuleLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as Error & { code?: unknown }).code;
  return code === "MODULE_NOT_FOUND" || code === "ERR_MODULE_NOT_FOUND";
}

/**
 * kb_upsert dryRun:true (and the former kb_validate_upsert preflight). With a
 * store it runs validateUpsertForCommit, the exact validation a real
 * kb_upsert runs before its first write, so a dry run accepts only what the
 * write would accept; without a store it runs the store-independent checks.
 */
export async function executeValidateUpsert(
  given: UpsertInput,
  context: OperationContext,
): Promise<OperationResult<ValidateUpsertPayload>> {
  // Previewed as kb_upsert writes it, fields in other places included.
  const normalized = normalizeUpsertInput(
    given as unknown as Record<string, unknown>,
  );
  const result = await previewUpsert(
    settledInput<UpsertInput>(normalized),
    context,
  );
  return withReadings(result, normalized.applied);
}

async function previewUpsert(
  input: UpsertInput,
  context: OperationContext,
): Promise<OperationResult<ValidateUpsertPayload>> {
  try {
    assertNoCredentialValue(input);
    const {
      entity,
      semantic,
      targetPath,
      storeWarnings,
      staged,
      inventoryApplied,
      derivedFields,
    } =
      context.prolog !== undefined
        ? await validateWithStore(input, context, context.prolog)
        : await validateWithoutStore(input, context);
    const subjectWarnings = await subjectLayerWarnings(
      input,
      entity,
      upsertDocumentBody(input, entity, context.workspaceRoot, { targetPath }),
      context.prolog,
      context.workspaceRoot,
    );
    const siblings = siblingRequirements({
      type: input.type,
      id: input.id,
      entity,
      workspaceRoot: context.workspaceRoot,
    });
    const payload: ValidateUpsertPayload = {
      valid: true,
      errors: [],
      warnings: [
        ...siblings.warnings,
        ...semantic.warnings,
        ...storeWarnings,
        ...entityContextWarnings(input, entity, context.workspaceRoot, {
          targetPath,
        }),
        ...subjectWarnings,
        ...quantityWarnings({
          type: input.type,
          id: input.id,
          entity,
          relationships: input.relationships ?? [],
          workspaceRoot: context.workspaceRoot,
        }),
      ],
      semanticAdvisor: semantic.receipt,
      normalizedPreview: entity,
      ...(inventoryApplied !== undefined ? { inventoryApplied } : {}),
      ...(derivedFields !== undefined ? { derivedFields } : {}),
      ...staged,
      ...(siblings.siblings.length > 0
        ? { siblings: siblings.siblings, nextActions: siblings.nextActions }
        : {}),
    };
    const stagedNote =
      staged === undefined
        ? ""
        : ` ${staged.stagedFacts.length} planned fact(s) were staged ahead of it (${staged.stagedFacts.join(", ")})${staged.removedRelationships === undefined ? "" : ` and ${staged.removedRelationships.length} relationship(s) would be removed`}; the batch introduces ${staged.whatIf.introduced.length} witness(es).`;
    return {
      content: [
        {
          type: "text",
          text: `kb_validate_upsert: payload is valid for kb_upsert preflight checks. No mutation was performed.${stagedNote}`,
        },
        ...siblingStepsText(siblings),
      ],
      structuredContent: payload,
    };
  } catch (error) {
    // A module that fails to load is a broken installation, not a property of
    // the payload: report it as a tool failure instead of an invalid payload.
    if (isModuleLoadFailure(error)) throw error;
    const message = error instanceof Error ? error.message : String(error);
    const errorCode = codedErrorOf(error)?.code;
    // Which refusal this is, as fixed rule ids and schema fields.
    const rejection =
      error instanceof KbRejection
        ? { code: error.code, issues: error.issues }
        : undefined;
    const payload: ValidateUpsertPayload = {
      valid: false,
      errors: [message],
      warnings: [],
      semanticAdvisor: null,
      normalizedPreview: null,
      ...(errorCode !== undefined ? { errorCode } : {}),
      ...(rejection !== undefined ? { rejection } : {}),
    };
    return {
      content: [
        {
          type: "text",
          text: `kb_validate_upsert: payload is invalid. ${message}`,
        },
      ],
      structuredContent: payload,
    };
  }
}
