import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { InputError } from "../../cli-errors.js";

import type { OperationContext } from "../../public/operations/runtime-types.js";
import type { ApplyPlanArgs, ApplyPlanInput } from "./apply-plan-types.js";
import type { CompilePlanV1 } from "./compile-intent.js";

/**
 * The compiled plans a later `kb_apply_plan { approvedPlanHash }` call loads
 * by hash, so an agent approves a plan without echoing it back. They are
 * derived runtime data under `.kb/recovery/` (never committed): the plan is
 * stored exactly as it was hashed, and applying it still checks the hash and
 * the live snapshots the plan names.
 */
const STORE_DIRECTORY = [".kb", "recovery", "compile-plans"] as const;

/** How long a stored plan stays applicable by hash alone. */
export const COMPILE_PLAN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const STORE_RECORD_VERSION = "kibi.compile-plan-store.v1" as const;

const HASH_PATTERN = /^[a-f0-9]{64}$/;

function storeDirectory(context: OperationContext): string {
  return path.join(path.resolve(context.workspaceRoot), ...STORE_DIRECTORY);
}

function planFile(context: OperationContext, planHash: string): string {
  return path.join(storeDirectory(context), `${planHash}.json`);
}

function pruneExpired(directory: string): void {
  const cutoff = Date.now() - COMPILE_PLAN_TTL_MS;
  for (const name of readdirSync(directory)) {
    const file = path.join(directory, name);
    const modified = statSync(file, { throwIfNoEntry: false })?.mtimeMs;
    if (modified !== undefined && modified < cutoff)
      rmSync(file, { force: true });
  }
}

/**
 * Stores a compiled plan under its hash. Returns false when it could not be
 * written (a read-only workspace); the caller then offers the full-plan form.
 */
export function storeCompilePlan(
  context: OperationContext,
  plan: CompilePlanV1,
): boolean {
  if (!HASH_PATTERN.test(plan.planHash)) return false;
  const directory = storeDirectory(context);
  const target = planFile(context, plan.planHash);
  const staging = `${target}.${process.pid}.tmp`;
  try {
    mkdirSync(directory, { recursive: true });
    pruneExpired(directory);
    writeFileSync(
      staging,
      `${JSON.stringify({
        version: STORE_RECORD_VERSION,
        storedAt: context.clock().toISOString(),
        plan,
      })}\n`,
    );
    renameSync(staging, target);
    return true;
  } catch {
    try {
      rmSync(staging, { force: true });
    } catch {
      // A staging file that cannot be reached cannot be left behind either.
    }
    return false;
  }
}

/**
 * The plan stored under `planHash`, exactly as compiled. Throws an error that
 * names the fix when none is stored or it has expired.
 */
export function loadStoredCompilePlan(
  context: OperationContext,
  planHash: string,
): CompilePlanV1 {
  const hash = planHash.toLowerCase();
  const fix =
    "Run kb_compile_intent again and apply the plan it returns with its approvedPlanHash, or pass the complete plan with approvedPlanHash.";
  let record: { storedAt?: unknown; plan?: unknown } | undefined;
  try {
    record = JSON.parse(readFileSync(planFile(context, hash), "utf8"));
  } catch {
    // Unreadable or absent: reported below.
  }
  const plan = record?.plan as CompilePlanV1 | undefined;
  if (!plan || plan.planHash !== hash)
    throw new InputError(
      "VALIDATION_FAILED",
      `Apply plan failed: no compiled plan with hash ${hash.slice(0, 12)} is stored for this workspace (it was never compiled here, or it was removed). ${fix}`,
    );
  const storedAt = Date.parse(String(record?.storedAt));
  if (
    !Number.isFinite(storedAt) ||
    context.clock().getTime() - storedAt > COMPILE_PLAN_TTL_MS
  )
    throw new InputError(
      "VALIDATION_FAILED",
      `Apply plan failed: the stored plan ${hash.slice(0, 12)} has expired (plans are kept for 7 days). ${fix}`,
    );
  return plan;
}

/**
 * An approvedPlanHash given without a plan names a compiled plan Kibi kept
 * when it produced it: load that plan so the call proceeds as if the plan had
 * been passed. A plan passed with the hash is used as given and must still
 * match the hash; nothing here lets a stored plan stand in for a different
 * one.
 */
export function withStoredPlan(
  args: ApplyPlanInput,
  context: OperationContext,
): ApplyPlanArgs {
  if ("plan" in args || "recoveryJournalId" in args) return args;
  const hashOnly = args as { approvedPlanHash?: unknown };
  if (typeof hashOnly.approvedPlanHash !== "string")
    throw new InputError(
      "VALIDATION_FAILED",
      "Apply plan failed: pass approvedPlanHash (the planHash kb_compile_intent returned), the complete plan with its approvedPlanHash, or recoveryJournalId",
    );
  if (!/^[a-f0-9]{64}$/i.test(hashOnly.approvedPlanHash))
    throw new InputError(
      "VALIDATION_FAILED",
      "Apply plan failed: approvedPlanHash must be a SHA-256 hash",
    );
  const plan = loadStoredCompilePlan(context, hashOnly.approvedPlanHash);
  return { plan, approvedPlanHash: plan.planHash };
}
