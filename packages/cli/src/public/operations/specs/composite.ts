import type { OperationContext } from "../runtime-types.js";
import type { OperationResult, OperationSpec } from "../types.js";
import { modelRequirementSpec, suggestPredicatesSpec } from "./modeling.js";
import { semanticAdvisorSpec } from "./semantic.js";
import { skillsListSpec, skillsLoadSpec, skillsReadSpec } from "./skills.js";
import { testPlanRoute } from "./test-plan.js";

/**
 * Composite operations keep the agent-facing tool list short. Each one
 * dispatches to an existing operation by `action` or `mode` and returns that
 * operation's payload unchanged plus the selector, so the narrower CLI routes
 * and the composite tool always agree.
 */
type Executor = (input: never, context: OperationContext) => Promise<unknown>;

function properties(spec: {
  readonly businessInputSchema: Readonly<Record<string, unknown>>;
}): Readonly<Record<string, unknown>> {
  const props = spec.businessInputSchema.properties;
  return props && typeof props === "object"
    ? (props as Readonly<Record<string, unknown>>)
    : {};
}

function requiredFields(spec: {
  readonly businessInputSchema: Readonly<Record<string, unknown>>;
}): readonly string[] {
  const required = spec.businessInputSchema.required;
  return Array.isArray(required) ? (required as string[]) : [];
}

type CompositeRoute = {
  readonly name?: string;
  readonly execute: Executor;
  readonly businessInputSchema: Readonly<Record<string, unknown>>;
};

/**
 * Per route, the parameters another route of the same composite owns that
 * mean the same thing here under another name. kb_model mode requirement
 * takes the claim's subject as subjectKey; mode predicates takes it as
 * subjectHint.
 */
const EQUIVALENT_PARAMETERS: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  kb_suggest_predicates: { subjectKey: "subjectHint" },
  kb_model_requirement: { subjectHint: "subjectKey" },
};

/** Routed operations whose `warnings` are `{ kind, message, nextAction }`. */
const RECORD_WARNING_OPERATIONS = new Set(["kb_model_requirement"]);

/**
 * A composite accepts every route's parameters, so a parameter of another
 * route passes schema validation and the chosen route silently ignores it.
 * Name each one instead, with the parameter this route uses for the same
 * thing when there is one.
 */
export function foreignParameterWarnings(
  selector: "action" | "mode",
  choice: string,
  routes: Readonly<Record<string, CompositeRoute>>,
  rest: Readonly<Record<string, unknown>>,
): Array<{ parameter: string; message: string; nextAction: string }> {
  const route = routes[choice];
  if (route === undefined) return [];
  const own = new Set(Object.keys(properties(route)));
  // An unnamed route reads as "undefined", which no table entry uses.
  const equivalents = EQUIVALENT_PARAMETERS[String(route.name)] ?? {};
  const warnings: Array<{
    parameter: string;
    message: string;
    nextAction: string;
  }> = [];
  for (const parameter of Object.keys(rest)) {
    if (own.has(parameter) || rest[parameter] === undefined) continue;
    // The chosen route never owns a parameter that got this far.
    const owners = Object.entries(routes)
      .filter(([, otherRoute]) => parameter in properties(otherRoute))
      .map(([other]) => `${selector}: ${other}`);
    if (owners.length === 0) continue;
    const equivalent = equivalents[parameter];
    warnings.push({
      parameter,
      message: `${parameter} is a ${owners.join(" / ")} argument; ${selector}: ${choice} ignored it.`,
      nextAction:
        equivalent !== undefined
          ? `Use ${equivalent} in ${selector}: ${choice}.`
          : `Drop ${parameter}, or switch to ${owners.join(" / ")} if that is what you meant.`,
    });
  }
  return warnings;
}

export async function dispatchComposite(
  selector: "action" | "mode",
  routes: Readonly<Record<string, CompositeRoute>>,
  input: Readonly<Record<string, unknown>>,
  context: OperationContext,
): Promise<OperationResult<Record<string, unknown>>> {
  const choice = input[selector];
  // A missing or non-string selector names no route either.
  const route = routes[String(choice)];
  if (route === undefined) {
    throw new Error(
      `${selector} must be one of: ${Object.keys(routes).join(", ")}`,
    );
  }
  const { [selector]: _selector, ...rest } = input;
  for (const field of requiredFields(route)) {
    if (rest[field] === undefined) {
      throw new Error(`${field} is required when ${selector} is ${choice}`);
    }
  }
  const result = await route.execute(rest as never, context);
  // Routed executors return an OperationResult; host adapters may hand back
  // the bare payload, which is used as-is.
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const wrapped =
    isRecord(result) && ("structuredContent" in result || "content" in result);
  const structured = wrapped ? result.structuredContent : result;
  const payload = isRecord(structured) ? structured : {};
  const content =
    wrapped && Array.isArray(result.content)
      ? (result.content as OperationResult["content"])
      : [{ type: "text", text: `${selector} ${String(choice)} completed` }];
  const ignored = foreignParameterWarnings(
    selector,
    String(choice),
    routes,
    rest,
  );
  if (ignored.length === 0) {
    return {
      content,
      structuredContent: { [selector]: choice, ...payload },
    };
  }
  // The routed payload's own warnings list carries them, in its own shape;
  // a payload without one gets them in the text content only.
  const asRecords = RECORD_WARNING_OPERATIONS.has(String(route.name));
  const routedWarnings = Array.isArray(payload.warnings)
    ? {
        warnings: [
          ...payload.warnings,
          ...ignored.map((warning) =>
            asRecords
              ? {
                  kind: "parameter_ignored",
                  message: warning.message,
                  nextAction: warning.nextAction,
                }
              : `${warning.message} ${warning.nextAction}`,
          ),
        ],
      }
    : {};
  return {
    content: [
      ...content,
      {
        type: "text",
        text: ignored
          .map((warning) => `${warning.message} ${warning.nextAction}`)
          .join("\n"),
      },
    ],
    structuredContent: { [selector]: choice, ...payload, ...routedWarnings },
  };
}

export const SKILL_ROUTES = {
  list: skillsListSpec,
  load: skillsLoadSpec,
  read: skillsReadSpec,
} as const;

export const MODEL_ROUTES = {
  analyze: semanticAdvisorSpec,
  requirement: modelRequirementSpec,
  predicates: suggestPredicatesSpec,
  "test-plan": testPlanRoute,
} as const;

export const skillsSpec = {
  name: "kb_skills",
  cliName: "skill",
  description:
    "Read bundled Kibi agent skills (workflow guidance). action:list returns the catalog; action:load returns a skill's metadata, Markdown body, declared resources and content hash (start with id 'kibi-usage'); action:read returns one manifest-declared resource. Read-only; does not require Prolog.",
  businessInputSchema: {
    type: "object",
    required: ["action"],
    properties: {
      action: {
        type: "string",
        enum: ["list", "load", "read"],
        description: "list, load (needs id) or read (needs id and resource).",
      },
      ...properties(skillsReadSpec),
    },
  },
  requiresProlog: false,
  effects: ["local-read"],
  kbEffect: "read",
  execute: (input, context) =>
    dispatchComposite("action", SKILL_ROUTES, input, context),
} as const satisfies OperationSpec;

export const modelSpec = {
  name: "kb_model",
  cliName: "model",
  description:
    "Turn requirement prose into checkable structure without writing the KB. Use it for one requirement's prose; to plan a whole change request use kb_compile_intent. mode:analyze returns the semantic advisor receipt: the clause ledger, what is grounded, what is ambiguous and suggested modeling (pass clauses for compound prose and optional typed kibi.logic.v1 interpretations). mode:requirement converts one claim (subjectKey, propertyKey, operator, value, or typed logic) into a strict-lane write set and applyPlan. mode:predicates ranks ontology predicate schemas and returns an applicable predicate-fact plan only for reviewed bindings, otherwise an ontology-gap observation. With requirementId, mode:predicates also returns a hash-bound plan (fact write plus requires_predicate link) for kb_apply_plan, whose contradictionAnalysis is the what-if over the current KB; other returned plans apply with kb_upsert, and kb_upsert dryRun with plannedFacts previews a requirement before its facts exist. mode:test-plan (entityId of a req or adr, not prose) returns the obligations of its typed claims, kb_upsert inputs for draft scenarios, the linked symbols tests must not mock and a test template that fails until implemented.",
  businessInputSchema: {
    type: "object",
    required: ["mode"],
    properties: {
      mode: {
        type: "string",
        enum: ["analyze", "requirement", "predicates", "test-plan"],
        description:
          "analyze (receipt), requirement (strict write set), predicates (predicate plan) or test-plan (entityId, no text).",
      },
      ...properties(semanticAdvisorSpec),
      ...properties(suggestPredicatesSpec),
      ...properties(modelRequirementSpec),
      ...properties(testPlanRoute),
    },
  },
  requiresProlog: true,
  effects: ["kb-read"],
  kbEffect: "read",
  execute: (input, context) =>
    dispatchComposite("mode", MODEL_ROUTES, input, context),
} as const satisfies OperationSpec;
