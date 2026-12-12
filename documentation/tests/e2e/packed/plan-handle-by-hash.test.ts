import assert from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  kibi,
  packAll,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

type CompiledPlan = {
  planHash?: string;
  status?: string;
  target?: { requirementId?: string };
  diagnostics?: string[];
  nextActions?: Array<{ operation: string; input: Record<string, unknown> }>;
  contradictionAnalysis?: {
    outcome?: string;
    reasons?: Array<{ reason: string; ids: string[] }>;
  };
};

// Inputs live outside the repository: a file written into the workspace
// changes its snapshot, which apply-plan treats as drift since compilation.
const inputDir = mkdtempSync(join(tmpdir(), "kibi-plan-handle-inputs-"));

function writeInput(name: string, value: Record<string, unknown>): string {
  const inputPath = join(inputDir, name);
  writeFileSync(inputPath, `${JSON.stringify(value)}\n`, "utf8");
  return inputPath;
}

/**
 * E2E: a compiled plan is applied from its hash alone, and a change to a firm
 * requirement's statement is returned for review instead of a ready plan.
 *
 * SCEN-kb-apply-plan-by-hash, SCEN-NEG-kb-apply-plan-by-hash-UNKNOWN-HASH,
 * SCEN-kb-compile-firm-statement-needs-review.
 */
if (RUN_NODE_TEST_SUITE) {
  describe(
    "E2E: plan handles and the firm statement guard",
    {
      timeout: 300000,
    },
    () => {
      let tarballs: Tarballs;
      let sandbox: TestSandbox;
      let hasProlog = false;

      before(
        async () => {
          hasProlog = checkPrologAvailable();
          if (!hasProlog) return;
          tarballs = await packAll();
          sandbox = createSandbox();
          await sandbox.install(tarballs);
          await sandbox.initGitRepo();
          await kibi(sandbox, ["init"]);
        },
        { timeout: 180000 },
      );

      after(
        async () => {
          if (sandbox) await sandbox.cleanup();
          rmSync(inputDir, { recursive: true, force: true });
        },
        { timeout: 60000 },
      );

      it(
        "applies a compiled plan from its approvedPlanHash alone",
        { timeout: 240000 },
        async () => {
          if (!hasProlog) return;
          const compile = await kibi(sandbox, [
            "compile-intent",
            "--input",
            writeInput("compile-create.json", {
              intent: "Customer data must be retained for 7 years.",
              mode: "create",
              context:
                "Fixture retention rule for the packed plan handle test; no further reason is stated.",
            }),
          ]);
          assert.strictEqual(
            compile.exitCode,
            0,
            compile.stdout + compile.stderr,
          );
          const result = JSON.parse(compile.stdout) as {
            data?: CompiledPlan;
            nextActions?: Array<{
              operation: string;
              input: Record<string, unknown>;
            }>;
          };
          const plan = result.data;
          assert.ok(plan?.planHash && plan.target?.requirementId);
          assert.strictEqual(plan.status, "ready", JSON.stringify(plan));
          const offered = result.nextActions?.find(
            (action) => action.operation === "kb_apply_plan",
          );
          assert.deepStrictEqual(offered?.input, {
            approvedPlanHash: plan.planHash,
          });

          const apply = await kibi(sandbox, [
            "apply-plan",
            "--input",
            writeInput("apply-by-hash.json", {
              approvedPlanHash: plan.planHash,
            }),
          ]);
          assert.strictEqual(apply.exitCode, 0, apply.stdout + apply.stderr);

          const query = await kibi(sandbox, [
            "query",
            "--input",
            writeInput("query.json", { id: plan.target.requirementId }),
          ]);
          assert.strictEqual(query.exitCode, 0, query.stdout + query.stderr);
          assert.ok(query.stdout.includes(plan.target.requirementId));
        },
      );

      it(
        "refuses an unknown hash and says to compile again",
        { timeout: 240000 },
        async () => {
          if (!hasProlog) return;
          const apply = await kibi(sandbox, [
            "apply-plan",
            "--input",
            writeInput("apply-unknown.json", {
              approvedPlanHash: "f".repeat(64),
            }),
          ]);
          assert.notStrictEqual(apply.exitCode, 0);
          assert.match(apply.stdout + apply.stderr, /compile/i);
        },
      );

      it(
        "returns needs_review for a changed firm statement and refuses to apply it",
        { timeout: 240000 },
        async () => {
          if (!hasProlog) return;
          const upsert = await kibi(sandbox, [
            "upsert",
            "--input",
            writeInput("firm.json", {
              type: "req",
              id: "REQ-packed-firm-retention",
              properties: {
                title: "Session token expiry",
                status: "open",
                firmness: "firm",
                origin: {
                  kind: "human",
                  ref: "Packed fixture: the person set this rule.",
                },
              },
              document: {
                body: "Session tokens must expire after 30 minutes.",
              },
              why: "Fixture rule the person set for the packed plan handle test.",
            }),
          ]);
          assert.strictEqual(upsert.exitCode, 0, upsert.stdout + upsert.stderr);

          const compile = await kibi(sandbox, [
            "compile-intent",
            "--input",
            writeInput("compile-firm.json", {
              intent: "Session tokens must expire after 60 minutes.",
              mode: "update",
              requirementId: "REQ-packed-firm-retention",
            }),
          ]);
          assert.strictEqual(
            compile.exitCode,
            0,
            compile.stdout + compile.stderr,
          );
          const result = JSON.parse(compile.stdout) as {
            data?: CompiledPlan;
            nextActions?: unknown[];
          };
          const plan = result.data;
          assert.strictEqual(
            plan?.status,
            "needs_review",
            JSON.stringify(plan),
          );
          assert.ok(
            plan.contradictionAnalysis?.reasons?.some(
              (reason) =>
                reason.reason === "firm_requirement_change" &&
                reason.ids.includes("REQ-packed-firm-retention"),
            ),
          );
          assert.deepStrictEqual(result.nextActions ?? [], []);

          const apply = await kibi(sandbox, [
            "apply-plan",
            "--input",
            writeInput("apply-review.json", {
              approvedPlanHash: plan.planHash as string,
            }),
          ]);
          assert.notStrictEqual(apply.exitCode, 0);
          assert.match(apply.stdout + apply.stderr, /needs_review/);
        },
      );
    },
  );
}
