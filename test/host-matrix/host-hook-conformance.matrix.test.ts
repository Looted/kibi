import { afterAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as fc from "fast-check";

import {
  captureReminder,
  rulePromptNote,
} from "../../packages/agent-core/src/decision-guard";
import { SUPPORTED_KB_SCHEMA_VERSION } from "../../packages/agent-core/src/kb-schema";
import {
  HOST_CAPABILITIES,
  type HostEvent,
  type HostName,
  SHARED_WITH_ENTRY,
} from "./capabilities";
import { type HostSession, openBundleSession } from "./drivers";
import { openDshSession } from "./dsh-driver";
import { openOpenCodeSession } from "./opencode-driver";
import { openPiSession } from "./pi-driver";
import { openVibeSession } from "./vibe-driver";
import {
  FIRM_FILE,
  SOURCE_FILE,
  cleanupAll,
  createWorkspace,
} from "./workspace";

const CAPTURE_HEADER = captureReminder(undefined).split("\n")[0] ?? "";
const SIGNOFF_FRAGMENT = "run `kibi signoff`";
const RULE_HEADER = (rulePromptNote("must never").split("\n")[0] ?? "")
  .replace(/\(it says.*$/, "")
  .trim();
const HASH_64 = "d".repeat(64);
const extraTempDirs: string[] = [];

function createNonKibiWorkspace(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-matrix-nonkibi-"));
  extraTempDirs.push(root);
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(root, FIRM_FILE),
    "export function computeTotal(price: number): number {\n  return Math.round(price * 100) / 100;\n}\n",
  );
  fs.writeFileSync(path.join(root, SOURCE_FILE), "export const helper = 1;\n");
  return root;
}

function createNewerSchemaWorkspace(schemaVersion = 999): string {
  const root = createWorkspace();
  fs.writeFileSync(
    path.join(root, ".kb/manifest.json"),
    `${JSON.stringify({ manifestVersion: 1, schemaVersion })}\n`,
  );
  return root;
}

function supports(host: HostName, event: HostEvent): boolean {
  return HOST_CAPABILITIES[host][event].supported;
}

function drives(host: HostName, event: HostEvent): boolean {
  return (
    supports(host, event) ||
    (SHARED_WITH_ENTRY[host]?.events.includes(event) ?? false)
  );
}

async function openHostSession(
  host: HostName,
  root: string,
): Promise<HostSession> {
  if (host === "opencode-v1") return openOpenCodeSession("v1", { root });
  if (host === "opencode-v2") return openOpenCodeSession("v2", { root });
  if (host === "vibe") return openVibeSession({ root });
  if (host === "pi") return openPiSession({ root });
  if (host === "dsh") return openDshSession({ root });
  return openBundleSession(host, { root });
}

type TraceAction =
  | { readonly kind: "prompt_plain" }
  | { readonly kind: "prompt_rule" }
  | { readonly kind: "read_firm" }
  | { readonly kind: "edit_firm" }
  | { readonly kind: "edit_source" }
  | { readonly kind: "mcp_dry_run" }
  | {
      readonly kind: "write_req";
      readonly via: "mcp" | "cli";
      readonly operation: "kb_record" | "kb_upsert" | "kb_apply_plan";
    };

const traceActionArb: fc.Arbitrary<TraceAction> = fc.oneof(
  fc.constant({ kind: "prompt_plain" as const }),
  fc.constant({ kind: "prompt_rule" as const }),
  fc.constant({ kind: "read_firm" as const }),
  fc.constant({ kind: "edit_firm" as const }),
  fc.constant({ kind: "edit_source" as const }),
  fc.constant({ kind: "mcp_dry_run" as const }),
  fc.record({
    kind: fc.constant("write_req" as const),
    via: fc.constantFrom<"mcp" | "cli">("mcp", "cli"),
    operation: fc.constantFrom<"kb_record" | "kb_upsert" | "kb_apply_plan">(
      "kb_record",
      "kb_upsert",
      "kb_apply_plan",
    ),
  }),
);

afterAll(() => {
  cleanupAll();
  for (const dir of extraTempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("every-host randomized hook conformance and boundary invariants", () => {
  test("non-Kibi workspaces stay completely silent and create zero .kb artifacts across randomized event traces on all host packages", async () => {
    const nonKibiStepArb = fc.constantFrom(
      "sessionStart",
      "promptRule",
      "read",
      "editFirm",
      "editSource",
      "stop",
    );

    await fc.assert(
      fc.asyncProperty(
        fc.array(nonKibiStepArb, { minLength: 3, maxLength: 6 }),
        async (steps) => {
          for (const host of Object.keys(HOST_CAPABILITIES) as HostName[]) {
            const root = createNonKibiWorkspace();
            const session = await openHostSession(host, root);
            try {
              for (const step of steps) {
                let out = "";
                if (step === "sessionStart") out = await session.sessionStart();
                else if (step === "promptRule")
                  out = await session.prompt(
                    "Orders must never exceed the credit limit.",
                  );
                else if (step === "read") out = await session.read();
                else if (step === "editFirm") out = await session.editFirm();
                else if (step === "editSource")
                  out = await session.editSource();
                else out = await session.stop();

                // Cursor pre-hooks return `{"permission":"allow"}` and OpenCode v2's driver wraps empty output as `{"output":""}`.
                expect(
                  out.replace(/\{"output":""\}|\ballow\b/g, "").trim(),
                  `${host} ${step}`,
                ).toBe("");
              }
              if (session.systemTransform) {
                expect(
                  await session.systemTransform(),
                  `${host} non-Kibi systemTransform`,
                ).not.toContain("REQ-checkout-rounding");
              }
              expect(
                fs.existsSync(path.join(root, ".kb")),
                `${host} must not create .kb in non-Kibi workspace`,
              ).toBe(false);
            } finally {
              session.close();
            }
          }
        },
      ),
      { numRuns: 3 },
    );
  }, 180_000);

  test("newer-schema workspaces refuse KB context extraction and emit the upgrade notice across all host packages", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({
          min: SUPPORTED_KB_SCHEMA_VERSION + 1,
          max: SUPPORTED_KB_SCHEMA_VERSION + 500,
        }),
        async (futureSchema) => {
          for (const host of Object.keys(HOST_CAPABILITIES) as HostName[]) {
            const root = createNewerSchemaWorkspace(futureSchema);
            const session = await openHostSession(host, root);
            try {
              const startOut = await session.sessionStart();
              const sysOut = session.systemTransform
                ? await session.systemTransform()
                : "";
              const promptOut = await session.prompt(
                "Checkout totals must never be negative.",
              );
              const readOut = await session.read();
              const firmOut = await session.editFirm();
              const stopOut = await session.stop();

              const upgradeSurface = [startOut, sysOut, promptOut].join("\n");
              expect(upgradeSurface, `${host} upgrade notice`).toContain(
                `Kibi schema ${futureSchema}`,
              );
              expect(upgradeSurface, `${host} upgrade advice`).toContain(
                "Upgrade Kibi",
              );

              // Refused KB must never leak requirement rows or firm-edit blocks.
              expect(readOut, `${host} read refused`).not.toContain(
                "REQ-checkout-rounding",
              );
              expect(firmOut, `${host} firmEdit refused`).not.toContain(
                "REQ-checkout-rounding",
              );
              expect(stopOut, `${host} stop refused`).toBe("");
            } finally {
              session.close();
            }
          }
        },
      ),
      { numRuns: 2 },
    );
  }, 120_000);

  test("randomized fast-check lifecycle event sequences satisfy read, firm-edit, rule-note, capture, and signoff invariants across all host packages", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(traceActionArb, { minLength: 3, maxLength: 6 }),
        async (actions) => {
          for (const host of Object.keys(HOST_CAPABILITIES) as HostName[]) {
            const root = createWorkspace();
            const session = await openHostSession(host, root);
            try {
              const startText = await session.sessionStart();
              if (supports(host, "sessionStart")) {
                expect(startText, `${host} sessionStart`).toContain(
                  "kb_search",
                );
              }

              let surfacedCheckoutReq = false;
              let sawFirmEdit = false;
              let sawRulePrompt = false;
              let sawSourceEdit = false;
              let recordedRequirement = false;
              let visiblyWroteRequirement = false;
              const transcript: string[] = [startText];

              for (const action of actions) {
                if (action.kind === "prompt_plain") {
                  transcript.push(
                    await session.prompt("Refactor the helper formatting."),
                  );
                } else if (action.kind === "prompt_rule") {
                  sawRulePrompt = true;
                  transcript.push(
                    await session.prompt(
                      "Refunds should never exceed the captured total.",
                    ),
                  );
                } else if (action.kind === "read_firm") {
                  const out = await session.read();
                  transcript.push(out);
                  if (!surfacedCheckoutReq && supports(host, "read")) {
                    expect(out, `${host} first read`).toContain(
                      "REQ-checkout-rounding",
                    );
                  }
                  surfacedCheckoutReq = true;
                } else if (action.kind === "edit_firm") {
                  const out = await session.editFirm();
                  transcript.push(out);
                  if (!sawFirmEdit && supports(host, "firmEdit")) {
                    expect(out, `${host} first firmEdit`).toContain(
                      "REQ-checkout-rounding",
                    );
                  }
                  sawFirmEdit = true;
                  surfacedCheckoutReq = true;
                } else if (action.kind === "edit_source") {
                  sawSourceEdit = true;
                  transcript.push(await session.editSource());
                } else if (action.kind === "mcp_dry_run") {
                  transcript.push(
                    await session.mcp("kb_record", {
                      statement: "Dry run rule.",
                      saidBy: "user",
                      dryRun: true,
                    }),
                  );
                } else {
                  recordedRequirement = true;
                  if (action.operation !== "kb_apply_plan") {
                    visiblyWroteRequirement = true;
                  }
                  if (action.via === "mcp") {
                    const payload =
                      action.operation === "kb_record"
                        ? { statement: "Guards never throw.", saidBy: "user" }
                        : action.operation === "kb_upsert"
                          ? {
                              type: "req",
                              id: "REQ-trace",
                              properties: {},
                            }
                          : {
                              plan: { entities: [] },
                              approvedPlanHash: HASH_64,
                            };
                    transcript.push(
                      await session.mcp(action.operation, payload),
                    );
                  } else {
                    const cli =
                      action.operation === "kb_record"
                        ? "npx --no-install kibi record --input rule.json"
                        : action.operation === "kb_upsert"
                          ? `printf '{"type":"req","id":"REQ-trace"}' | npx --no-install kibi upsert --input -`
                          : "npx --no-install kibi apply-plan --input plan.json";
                    transcript.push(await session.shell(cli));
                  }
                }
              }

              if (drives(host, "prompt") && sawRulePrompt) {
                // Some hosts hold the rule note until the agent's next tool
                // call, so every trace ends with a read and an edit before
                // the transcript is judged.
                transcript.push(await session.read());
                transcript.push(await session.editSource());
                sawSourceEdit = true;
                expect(
                  transcript.join("\n"),
                  `${host} rule prompt note`,
                ).toContain(RULE_HEADER);
              }

              const stopText = await session.stop();
              if (drives(host, "stop")) {
                if (sawSourceEdit && !recordedRequirement) {
                  const expectedCapture =
                    sawRulePrompt && drives(host, "prompt")
                      ? "this session changed source files, and nothing was recorded in the knowledge base."
                      : CAPTURE_HEADER;
                  expect(stopText, `${host} unrecorded edit`).toContain(
                    expectedCapture,
                  );
                } else if (recordedRequirement) {
                  expect(stopText, `${host} recorded edit`).not.toContain(
                    CAPTURE_HEADER,
                  );
                  expect(stopText, `${host} recorded edit`).not.toContain(
                    "nothing was recorded in the knowledge base.",
                  );
                }
                if (visiblyWroteRequirement) {
                  expect(stopText, `${host} signoff reminder`).toContain(
                    SIGNOFF_FRAGMENT,
                  );
                } else {
                  expect(stopText, `${host} no signoff`).not.toContain(
                    SIGNOFF_FRAGMENT,
                  );
                }
              }
            } finally {
              session.close();
            }
          }
        },
      ),
      { numRuns: 5 },
    );
  }, 300_000);
});
