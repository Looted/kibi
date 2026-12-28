import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  Harness,
  type Variation,
  catalog,
} from "./self-consistency-harness.js";
import {
  type ConsumerWorkspace,
  type Json,
  QUOTA_SUBJECT,
  type WorkspaceOptions,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The write scenarios of the self-consistency harness: every write operation
 * of the catalog, driven through its public route in one seed workspace and
 * checked by P1 and P2 (see `self-consistency-harness.ts`). The seed
 * deliberately differs from the repository's own habits: a requirement's file
 * name is not its id, and one requirement is firm.
 *
 * `defineWriteScenarios` registers them for one point of the workspace: the
 * conventional one, or one a variation moves off it (documents under file
 * names that are not their ids, paths spelled in other forms, a workspace
 * path with a space and non-ASCII letters, the locale unset, Kibi in a member
 * folder of a monorepo).
 */

const PROOF_COMMAND = `import { writeFileSync } from "node:fs";
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
const tests = selected.map((testId) => ({
  test_id: testId,
  outcome: "passed",
  steps: [{ step_index: 1, command: ["node", "scripts/proof.mjs", testId], outcome: "passed", exit_code: 0 }],
}));
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) writeFileSync(reportPath, JSON.stringify({ version: "kibi.proof-test-report.v1", tests }));
process.exit(0);
`;

export const INTAKE = `export function acceptMail(sender: string): boolean {
  return sender.endsWith("@example.org");
}

export function rejectForwarded(subject: string): boolean {
  return subject.startsWith("Fwd:");
}
`;
const LEDGER = `export function retainLedger(years: number): number {
  return Math.max(years, 7);
}

export function exportLedger(rows: number[]): string {
  return rows.join(",");
}
`;

const WHY_SENDERS =
  "Forged mail reached the archive last quarter and the cleanup took a week of the support team.";
const WHY_NARROW =
  "Forwarded mail kept slipping through the sender check, so the owners asked for a stricter rule.";

function succeedsWith(result: Json): Json {
  return result.data as Json;
}

function requirementInput(
  id: string,
  statement: string,
  why: string,
  extra: Json = {},
  properties: Json = {},
): Json {
  return {
    type: "req",
    id,
    properties: {
      title: statement.replace(/\.$/, ""),
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
      ...properties,
    },
    document: { body: `${statement}\n` },
    why,
    ...extra,
  };
}

/**
 * How much of the scenarios a point runs: `core` the flows that give every
 * write operation, every path it takes and every kind of document a write
 * touches one run, `all` every flow. A `core` flow needs only the documents
 * of `core` flows.
 */
export type Tier = "core" | "all";
const TIERS: readonly Tier[] = ["core", "all"];

/** Where the write scenarios run. */
export type ScenarioPoint = Readonly<{
  /** Names the point in failure messages. */
  seed: string;
  /** Directory-name prefix of the workspace (its random suffix follows). */
  prefix: string;
  /** How the workspace is laid out and run. */
  workspace?: WorkspaceOptions;
  /** How the harness moves the workspace off the conventional point. */
  variation?: Variation;
  /** Which flows run (default: all). */
  tier?: Tier;
  /** Wraps the scenarios in a describe of this name (none: top level). */
  label?: string;
}>;

/** What a registered set of scenarios exposes to the tests that follow it. */
export type ScenarioRun = Readonly<{
  workspace: () => ConsumerWorkspace;
  /** Where the knowledge base was when the scenarios ended. */
  anchoring: () => { atRoot: boolean; anywhereElse: string[] } | undefined;
  harness: () => Harness;
  /** Write operations the scenarios drive (see `scenario`). */
  operations: ReadonlySet<string>;
  expectClean: () => void;
}>;

export function defineWriteScenarios(point: ScenarioPoint): ScenarioRun {
  const operations = new Set<string>();
  const scenario = (operation: string): void => {
    operations.add(operation);
  };
  // A scenario test of a tier the point does not run is not registered.
  const scenarioTest = (
    tier: Tier,
    name: string,
    body: () => void,
    timeout: number,
  ): void => {
    if (TIERS.indexOf(tier) <= TIERS.indexOf(point.tier ?? "all"))
      test(name, body, timeout);
  };
  let ws: ConsumerWorkspace;
  let h: Harness;

  /** The failures of the steps so far, as one assertion with the whole list. */
  function expectClean(): void {
    const failures = h.failures.splice(0);
    expect(failures.join("\n\n") || "no failures").toBe("no failures");
  }

  function moveToOddStem(id: string, stem: string): void {
    // A written file is committed before it moves, as a person would.
    ws.git("add", "-A");
    h.commitIfChanged(`before moving ${id}`);
    ws.git("mv", `.kb/requirements/${id}.md`, `.kb/requirements/${stem}.md`);
    ws.sync();
    h.reset();
  }

  let anchoring: { atRoot: boolean; anywhereElse: string[] } | undefined;

  /** The folders under `root` that hold a knowledge base of their own. */
  function foldersWithKb(root: string): string[] {
    const found: string[] = [];
    const walk = (folder: string) => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name === ".git") continue;
        if (entry.name === "node_modules") continue;
        const next = path.join(folder, entry.name);
        if (entry.name === ".kb") found.push(path.relative(root, folder));
        else walk(next);
      }
    };
    walk(root);
    return found.filter((folder) => folder !== "");
  }

  const body = () => {
    beforeAll(() => {
      ws = createConsumerWorkspace(point.prefix, point.workspace);
      ws.write("src/intake.ts", INTAKE);
      ws.write("src/ledger.ts", LEDGER);
      ws.write(
        ".kb/proof/integrations.json",
        `${JSON.stringify(
          {
            version: "kibi.proof-integration.v1",
            integrations: [
              {
                id: "seed-proof",
                producer: "command",
                command: ["node", "scripts/proof.mjs"],
                targets: ["default"],
              },
            ],
          },
          null,
          2,
        )}\n`,
      );
      ws.write("scripts/proof.mjs", PROOF_COMMAND);
      ws.write(
        ".kibi/impact-policy.json",
        `${JSON.stringify(
          {
            contractVersion: "kibi.impact-policy.v1",
            id: "review-policy",
            version: "1",
            allowUnsupportedReview: true,
            allowedPartial: [],
            notApplicablePaths: [],
          },
          null,
          2,
        )}\n`,
      );
      ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
      ws.git("add", "-A");
      ws.git("commit", "-q", "-m", "seed");
      ws.sync();
      h = new Harness(ws, { catalog, variation: point.variation }, point.seed);
    }, 300_000);

    afterAll(() => {
      if (ws !== undefined)
        anchoring = {
          atRoot: existsSync(path.join(ws.root, ".kb", "manifest.json")),
          anywhereElse: foldersWithKb(ws.root),
        };
      ws?.cleanup();
    });

    describe("the operation catalog is covered", () => {
      test("every write operation has a scenario (checked at the end)", () => {
        expect(catalog.filter((spec) => spec.writes).length).toBeGreaterThan(5);
      });
    });

    describe("kb_upsert", () => {
      scenarioTest(
        "core",
        "a new requirement with its reason",
        () => {
          scenario("kb_upsert");
          h.write(
            "upsert new requirement",
            "kb_upsert",
            requirementInput(
              "REQ-intake-allowed-senders",
              "Intake mail is accepted only from allowed senders.",
              WHY_SENDERS,
            ),
          );
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "a requirement whose file name is not its id",
        () => {
          h.write(
            "upsert firm requirement",
            "kb_upsert",
            requirementInput(
              "REQ-ledger-retention",
              "Ledger rows are retained for at least seven years.",
              "Auditors need seven years of ledger history, the owner said in the review.",
              {},
              {
                firmness: "firm",
                origin: {
                  kind: "human",
                  ref: "keep the ledger for seven years, the auditors insist",
                },
              },
            ),
          );
          moveToOddStem("REQ-ledger-retention", "ledger-seven-year-rule");
          h.write("update requirement under an odd file name", "kb_upsert", {
            type: "req",
            id: "REQ-ledger-retention",
            properties: { tags: ["retention"] },
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "a scenario, a test with a proof contract, and link-only writes",
        () => {
          h.write("upsert scenario and test", "kb_upsert", {
            type: "scenario",
            id: "SCEN-intake-forged-mail",
            properties: {
              title: "Forged mail is turned away at intake",
              status: "active",
              priority: "must",
              expects: "success",
            },
            document: {
              body: "Given mail from a sender outside the allowed list, when it reaches intake, then it is refused.\n",
            },
          });
          h.write("upsert test with proof contract", "kb_upsert", {
            type: "test",
            id: "TEST-intake-forged-mail",
            properties: {
              title: "Intake refuses forged mail",
              status: "passing",
              verification_scope: "end_to_end",
              verification_perspective: "consumer",
              proof_contract: {
                version: "kibi.proof-contract.v1",
                integration: "seed-proof",
                required_proofs: [
                  { symbol_id: "SYM-intake-forged-proof", target: "default" },
                ],
                success_policy: "all_required_first_attempt",
              },
            },
            document: {
              body: "Sends mail from an outside sender through intake and records a receipt that it was refused.\n",
            },
          });
          h.write("upsert link only", "kb_upsert", {
            type: "scenario",
            id: "SCEN-intake-forged-mail",
            relationships: [
              {
                type: "verified_by",
                from: "SCEN-intake-forged-mail",
                to: "TEST-intake-forged-mail",
              },
            ],
          });
          h.write("upsert link requirement to scenario", "kb_upsert", {
            type: "req",
            id: "REQ-intake-allowed-senders",
            relationships: [
              {
                type: "specified_by",
                from: "REQ-intake-allowed-senders",
                to: "SCEN-intake-forged-mail",
              },
            ],
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "paths in a symbol, an implementedBy entry, a document and a proof contract",
        () => {
          scenario("kb_upsert");
          h.write("upsert symbol with a source file", "kb_upsert", {
            type: "symbol",
            id: "SYM-intake-reject-forwarded",
            properties: {
              title: "rejectForwarded",
              status: "active",
              sourceFile: "src/intake.ts",
            },
            relationships: [
              {
                type: "implements",
                from: "SYM-intake-reject-forwarded",
                to: "REQ-intake-allowed-senders",
              },
            ],
          });
          h.write(
            "upsert requirement implemented by code, at a given path",
            "kb_upsert",
            requirementInput(
              "REQ-intake-forward-prefix",
              "Forwarded mail is recognised by the prefix of its subject.",
              WHY_NARROW,
              {
                implementedBy: [
                  { sourceFile: "src/intake.ts", symbol: "rejectForwarded" },
                ],
                document: {
                  path: ".kb/requirements/intake/REQ-intake-forward-prefix.md",
                  body: "Forwarded mail is recognised by the prefix of its subject.\n",
                },
                plannedFacts: [
                  {
                    type: "fact",
                    id: "FACT-intake-forwarded-seen",
                    properties: {
                      title: "Forwarded mail was seen at intake",
                      status: "active",
                      fact_kind: "observation",
                    },
                    document: {
                      path: ".kb/facts/intake/FACT-intake-forwarded-seen.md",
                      body: "The owners saw forwarded mail reach intake last week and asked for it to be turned away.\n",
                    },
                  },
                ],
              },
            ),
          );
          h.write("upsert test with a witness and bindings", "kb_upsert", {
            type: "test",
            id: "TEST-intake-witness",
            properties: {
              title: "Intake compiles its witness",
              status: "passing",
              verification_scope: "end_to_end",
              verification_perspective: "consumer",
              proof_contract: {
                version: "kibi.proof-contract.v1",
                integration: "seed-proof",
                required_proofs: [
                  { symbol_id: "SYM-intake-witness-proof", target: "default" },
                ],
                success_policy: "all_required_first_attempt",
                witness: { path: "src/intake.ts" },
              },
              proof_bindings: [
                {
                  symbol_id: "SYM-intake-witness-proof",
                  target: "default",
                  source_file: "src/intake.ts",
                  line: 1,
                },
              ],
            },
            document: {
              body: "Compiles the intake module as the witness of the proof, so the owners can see that mail from an outside sender is turned away before the type checker accepts the change.\n",
            },
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "a replacement through upsert: refused without the reason, then the retry",
        () => {
          const input = requirementInput(
            "REQ-intake-no-forwarded",
            "Intake mail is accepted only from allowed senders and never when forwarded.",
            WHY_NARROW,
            {
              relationships: [
                {
                  type: "supersedes",
                  from: "REQ-intake-no-forwarded",
                  to: "REQ-intake-allowed-senders",
                },
              ],
            },
          );
          const refused = h.write(
            "upsert replacement without old reason",
            "kb_upsert",
            input,
            {
              refused: true,
            },
          );
          expect(refused.status, JSON.stringify(refused)).toBe("error");
          const retry = (refused.nextActions as Array<{ input: Json }>)[0]
            ?.input;
          expect(retry, JSON.stringify(refused)).toBeDefined();
          // The documented flow: the replacement, then the old requirement closed.
          h.write("upsert replacement retry", "kb_upsert", retry as Json, {
            followedBy: [
              {
                operation: "kb_upsert",
                input: {
                  type: "req",
                  id: "REQ-intake-allowed-senders",
                  properties: { status: "closed" },
                },
              },
            ],
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "a replacement that drops the reason on the person's words",
        () => {
          h.write(
            "upsert requirement to be dropped",
            "kb_upsert",
            requirementInput(
              "REQ-intake-subject-lines",
              "Intake rejects mail whose subject line is empty.",
              "Empty subjects made the archive search useless for the support team, owners said.",
            ),
          );
          h.write(
            "upsert replacement with dropsReason",
            "kb_upsert",
            requirementInput(
              "REQ-intake-subject-lines-lenient",
              "Intake accepts mail with an empty subject line and files it under no subject.",
              "Support now searches by sender, so an empty subject no longer matters to them.",
              {
                dropsReason:
                  "the subject search reason is gone, support searches by sender now",
                relationships: [
                  {
                    type: "supersedes",
                    from: "REQ-intake-subject-lines-lenient",
                    to: "REQ-intake-subject-lines",
                  },
                ],
              },
              {
                origin: {
                  kind: "human",
                  ref: "the subject search reason is gone, support searches by sender now",
                },
              },
            ),
            {
              followedBy: [
                {
                  operation: "kb_upsert",
                  input: {
                    type: "req",
                    id: "REQ-intake-subject-lines",
                    properties: { status: "closed" },
                  },
                },
              ],
            },
          );
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "a misplaced reason is refused with an input that works",
        () => {
          const refused = h.write(
            "upsert reason inside properties",
            "kb_upsert",
            requirementInput(
              "REQ-intake-empty-sender",
              "Intake rejects mail whose sender is empty.",
              WHY_SENDERS,
              { why: undefined },
              { why: WHY_SENDERS },
            ),
            { refused: true },
          );
          void refused;
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "planned facts with documents, as kb_model returns them",
        () => {
          scenario("kb_upsert");
          const model = h.call("model requirement", "kb_model", {
            mode: "requirement",
            text: "A client may make at most 100 calls per window.",
            subjectKey: "client.call_quota",
            propertyKey: "remaining",
            operator: "lte",
            value: 100,
            confidence: 0.9,
            requirementId: "REQ-quota-cap",
          });
          const plan = (succeedsWith(model).applyPlan as Json[]) ?? [];
          expect(plan.length).toBeGreaterThan(1);
          const last = plan[plan.length - 1] as Json;
          const facts = plan.slice(0, -1).map((entry) => ({
            ...entry,
            document: {
              body: "A property of the client call quota the requirement constrains.\n",
            },
          }));
          h.write("upsert with plannedFacts documents", "kb_upsert", {
            ...last,
            why: "Gateway capacity is shared, so the owners capped the calls a client may make.",
            plannedFacts: facts,
          });
          expectClean();
        },
        300_000,
      );
    });

    describe("kb_record", () => {
      scenarioTest(
        "core",
        "a default rule, a firm rule, a replacement with dropsReason",
        () => {
          scenario("kb_record");
          h.write("record agent rule with code", "kb_record", {
            statement: "Forwarded mail must be rejected at intake.",
            why: WHY_NARROW,
            saidBy: "agent",
            code: [{ file: "src/intake.ts", symbol: "rejectForwarded" }],
          });
          const firm = h.write("record firm rule", "kb_record", {
            statement: "Ledger exports must list every row exactly once.",
            why: "Auditors reconcile the export against the database row by row.",
            saidBy: "user",
            quote: "every row exactly once, auditors reconcile the export",
            code: [{ file: "src/ledger.ts", symbol: "exportLedger" }],
          });
          const recorded = (succeedsWith(firm).id as string) ?? "";
          expect(recorded).toMatch(/^REQ-/);
          h.write("record replacement dropping a reason", "kb_record", {
            statement:
              "Ledger exports must list every row once and sort them by date.",
            why: "Auditors read the export top to bottom, so the order matters to them.",
            saidBy: "user",
            quote:
              "sort by date, and the old reason is gone since we reconcile elsewhere",
            supersedes: [recorded],
            dropsReason: "the old reason is gone since we reconcile elsewhere",
            code: [{ file: "src/ledger.ts", symbol: "exportLedger" }],
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "a reason sent inside properties",
        () => {
          const refused = h.write(
            "record reason inside properties",
            "kb_record",
            {
              statement: "Intake must log every refused sender.",
              properties: { why: WHY_SENDERS },
              saidBy: "agent",
              code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
            },
            { refused: true },
          );
          void refused;
          expectClean();
        },
        300_000,
      );
    });

    describe("kb_supersede", () => {
      scenarioTest(
        "core",
        "a default requirement, in two calls",
        () => {
          scenario("kb_supersede");
          const input: Json = {
            from: "REQ-intake-no-forwarded",
            to: "REQ-intake-no-forwarded-or-bulk",
            statement:
              "Intake mail is accepted only from allowed senders and never when forwarded or bulk.",
            why: "Bulk mail from allowed senders flooded the archive, so the owners extended the rule to it.",
            origin: { kind: "agent", ref: "Team chat" },
            plannedFacts: [
              {
                type: "fact",
                id: "FACT-intake-bulk-seen",
                properties: {
                  title: "Bulk mail flooded the archive",
                  status: "active",
                  fact_kind: "observation",
                },
                document: {
                  path: ".kb/facts/intake/FACT-intake-bulk-seen.md",
                  body: "The owners reported in team chat that bulk mail from allowed senders had flooded the archive.\n",
                },
              },
            ],
          };
          const plan = h.call("supersede plan", "kb_supersede", input);
          const planned = succeedsWith(plan);
          expect(planned.outcome, JSON.stringify(plan)).toBe("plan_returned");
          h.write("supersede apply", "kb_supersede", {
            ...input,
            approvedPlanHash: planned.planHash,
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "a firm requirement under an odd file name, with the reason dropped and the firmness kept",
        () => {
          const input: Json = {
            from: "REQ-ledger-retention",
            to: "REQ-ledger-retention-twelve",
            statement: "Ledger rows are retained for at least twelve years.",
            why: "The regulator raised the retention period to twelve years for all ledgers.",
            origin: {
              kind: "human",
              ref: "seven years no longer applies, the regulator now wants twelve",
            },
            dropsReason:
              "seven years no longer applies, the regulator now wants twelve",
            firmness: "firm",
          };
          const planned = succeedsWith(
            h.call("supersede firm plan", "kb_supersede", input),
          );
          h.write("supersede firm apply", "kb_supersede", {
            ...input,
            approvedPlanHash: planned.planHash,
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "a supersede that carries planned facts with documents",
        () => {
          const model = h.call("model requirement for supersede", "kb_model", {
            mode: "requirement",
            text: "A client may make at most 50 calls per window.",
            subjectKey: "client.call_quota",
            propertyKey: "remaining",
            operator: "lte",
            value: 50,
            confidence: 0.9,
            requirementId: "REQ-quota-cap-fifty",
          });
          const plan = (succeedsWith(model).applyPlan as Json[]) ?? [];
          const facts = plan.slice(0, -1).map((entry) => ({
            ...entry,
            document: { body: "A property of the client call quota.\n" },
          }));
          const input: Json = {
            from: "REQ-quota-cap",
            to: "REQ-quota-cap-fifty",
            statement: "A client may make at most 50 calls per window.",
            why: "Gateway load rose after launch, so the owners halved the calls a client may make.",
            origin: { kind: "agent", ref: "Team chat" },
            plannedFacts: facts,
          };
          const planned = succeedsWith(
            h.call("supersede planned facts plan", "kb_supersede", input),
          );
          h.write("supersede planned facts apply", "kb_supersede", {
            ...input,
            approvedPlanHash: planned.planHash,
          });
          expectClean();
        },
        300_000,
      );
    });

    describe("kb_delete and kb_apply_plan", () => {
      scenarioTest(
        "core",
        "a relationship, an authored entity through its plan, and a requirement",
        () => {
          scenario("kb_delete");
          scenario("kb_apply_plan");
          h.write("delete relationship", "kb_delete", {
            relationships: [
              {
                type: "specified_by",
                from: "REQ-intake-allowed-senders",
                to: "SCEN-intake-forged-mail",
              },
            ],
          });
          const deletion = h.call("delete authored scenario", "kb_delete", {
            ids: ["SCEN-intake-forged-mail"],
          });
          const data = succeedsWith(deletion);
          if (data.outcome === "plan_returned") {
            const next = (
              deletion.nextActions as Array<{ operation: string; input: Json }>
            )[0];
            expect(next?.operation).toBe("kb_apply_plan");
            h.write(
              "apply deletion plan",
              "kb_apply_plan",
              next?.input as Json,
            );
          }
          h.call("delete requirement", "kb_delete", {
            ids: ["REQ-intake-allowed-senders"],
          });
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "all",
        "a compiled intent",
        () => {
          const plan = succeedsWith(
            h.call("compile intent", "kb_compile_intent", {
              intent:
                "Checkout may happen only when the cart total is positive.",
              mode: "create",
              requirementId: "REQ-checkout-positive-total",
              context:
                "Seed rule for the self-consistency suite: checkout needs a positive cart total; no further reason is stated.",
              scenarioDrafts: [
                {
                  id: "SCEN-checkout-free-order",
                  title: "A fully discounted order is refused at checkout",
                  body: "A customer applies a full discount so the cart total falls to zero and tries to check out, which the rule must refuse.",
                },
              ],
              testDrafts: [
                {
                  id: "TEST-checkout-free-order",
                  title: "Verify: a fully discounted order is refused",
                  body: "Submits the zero total order through checkout and asserts it is refused.",
                  scenarioIds: ["SCEN-checkout-free-order"],
                },
              ],
            }),
          );
          expect(plan.status).toBe("ready");
          h.write("apply compiled plan", "kb_apply_plan", {
            plan,
            approvedPlanHash: plan.planHash,
          });
          expectClean();
        },
        300_000,
      );
    });

    describe("kb_ingest_proof", () => {
      scenarioTest(
        "core",
        "a proof run through kibi prove",
        () => {
          scenario("kb_ingest_proof");
          // `kibi prove` is the documented producer of kb_ingest_proof input and
          // its public route: it runs the integration and ingests the artifact.
          h.write(
            "prove ingests the artifact",
            "kb_ingest_proof",
            {},
            {
              exec: () => {
                const run = ws.kibi([
                  "prove",
                  "--requirement",
                  "REQ-intake-no-forwarded-or-bulk",
                ]);
                return {
                  status: run.status === 0 ? "success" : "error",
                  error: {
                    code: "PROVE_FAILED",
                    message: run.stderr || run.stdout,
                  },
                  output: `${run.stdout}\n${run.stderr}`,
                };
              },
            },
          );
          expectClean();
        },
        300_000,
      );
    });

    describe("kb_review_firm_edit and kb_author_impact_review", () => {
      scenarioTest(
        "core",
        "a verdict on an edit of firm code",
        () => {
          scenario("kb_review_firm_edit");
          const statement = "Ledger retention is at least seven years.";
          const firmId = (
            succeedsWith(
              h.write("record firm rule on the retention code", "kb_record", {
                statement,
                why: "Auditors need the ledger for seven years, the owner said in the review.",
                saidBy: "user",
                quote: "retention is at least seven years, auditors insist",
                code: [{ file: "src/ledger.ts", symbol: "retainLedger" }],
              }),
            ) as Json
          ).id as string;
          expect(firmId).toMatch(/^REQ-/);
          h.write(
            "review firm edit",
            "kb_review_firm_edit",
            {
              reviews: [
                {
                  requirementId: firmId,
                  sourceFile: "src/ledger.ts",
                  symbol: "retainLedger",
                  verdict: "keeps",
                  note: "The floor is written another way; still seven years at least.",
                  statementVersion: firmEditStatementVersion(statement),
                },
              ],
            },
            {
              prepare: () => {
                // keeps answers for code written under the rule. Code older
                // than its record takes an assumption (assumption-flow).
                ws.write(
                  "src/ledger.ts",
                  LEDGER.replace(
                    "return Math.max(years, 7);",
                    "const floor = 7;\n  return Math.max(years, floor);",
                  ),
                );
                ws.git("add", "src/ledger.ts");
                ws.git("commit", "-q", "-m", "name the retention floor");
                ws.write(
                  "src/ledger.ts",
                  LEDGER.replace(
                    "return Math.max(years, 7);",
                    "const floor = 7;\n  return Math.max(floor, years);",
                  ),
                );
                ws.git("add", "src/ledger.ts");
              },
            },
          );
          expectClean();
        },
        300_000,
      );

      scenarioTest(
        "core",
        "an impact review of the staged snapshot",
        () => {
          scenario("kb_author_impact_review");
          h.write(
            "author impact review",
            "kb_author_impact_review",
            () => {
              const prepared = h.call(
                "prepare impact review",
                "kb_prepare_impact_review",
                { scope: { kind: "staged" } },
              );
              const fingerprint = (
                (
                  (prepared.data as Json | null)?.recordHeaders as
                    | Json
                    | undefined
                )?.scope as Json | undefined
              )?.fingerprint;
              expect(
                fingerprint,
                JSON.stringify(prepared).slice(0, 600),
              ).toBeString();
              return {
                scope: { kind: "staged" },
                scopeFingerprint: fingerprint,
                reviewer: { id: "self-consistency" },
                files: [
                  {
                    path: "src/notes.ts",
                    decision: {
                      kind: "no_impact",
                      reason: "A constant was added.",
                      rationale: "No requirement is scoped to the file.",
                    },
                  },
                ],
              };
            },
            {
              prepare: () => {
                ws.write(
                  "src/notes.ts",
                  "// A note the impact review decides on.\n",
                );
                ws.git("add", "-A");
              },
            },
          );
          expectClean();
        },
        300_000,
      );
    });
  };
  if (point.label === undefined) body();
  else describe(point.label, body);

  return {
    workspace: () => ws,
    /** Where the knowledge base was when the scenarios ended. */
    anchoring: () => anchoring,
    harness: () => h,
    operations,
    expectClean,
  };
}
