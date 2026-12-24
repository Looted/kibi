// executable_for TEST-KIBI-BOOTSTRAP-PLAN-APPLY
import { afterEach, describe, expect, test } from "bun:test";
import { stringifyYaml as dumpYaml } from "../../src/utils/yaml-frontmatter.js";
import { bootstrapPlanHash } from "../../src/operations/bootstrap/types.js";
import type { UpsertInput } from "../../src/operations/mutation/types.js";
import { validateUpsertInput } from "../../src/operations/mutation/validation.js";
import { LATEST_KB_SCHEMA_VERSION } from "../../src/utils/schema-version.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});
function workspace(): ConsumerWorkspace {
  if (!ws) throw new Error("Consumer workspace has not been initialized");
  return ws;
}
function planClaims(statements: string[], syncFirst = false): Json {
  ws = createConsumerWorkspace("kibi-bootstrap-writes-");
  if (syncFirst) {
    ws.write(
      "src/library.ts",
      "export const libraryName = 'Fictional library';\n",
    );
    ws.git("add", ".");
    ws.git("commit", "-m", "Initialize consumer source snapshot");
    ws.sync();
    ws.json(["upsert"], {
      type: "fact",
      id: "FACT-existing-observation",
      properties: {
        title: "Existing library observation",
        status: "active",
        fact_kind: "observation",
      },
    });
  }
  return (
    ws.json(["plan-bootstrap"], {
      bootstrapContext: {
        projectSummary: "Report exports with explicit product constraints.",
        verificationAnchors: ["bun test"],
        knowledgeSources: [
          {
            id: "spec",
            title: "Product spec",
            kind: "specification",
            locator: "https://example.com/spec",
            authority: "authoritative",
            component: "editor",
          },
        ],
        intentClaims: statements.map((statement, index) => ({
          statement,
          sourceId: "spec",
          reference: `claim:${index + 1}`,
          excerpt: `The spec says: ${statement}`,
        })),
      },
    }).data as Json
  ).plan as Json;
}

describe("bootstrap writes through the real CLI and Prolog engine", () => {
  test("require, forbid, retention and boolean claims apply and unparseable claims stay follow-ups", () => {
    const plan = planClaims([
      "Users must be able to export reports as CSV.",
      "Refunds must not exceed the original charge.",
      "Logs must be retained for 7 days.",
      "Telemetry must be disabled.",
      "People like reports.",
    ]);
    expect(plan.status).toBe("ready");
    const actions = plan.actions as { payload: UpsertInput }[];
    for (const action of actions)
      expect(() =>
        validateUpsertInput(action.payload, new Date()),
      ).not.toThrow();
    const applied = workspace().json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(applied.status).toBe("success");
    expect((applied.data as Json).outcome).toBe("applied");
    expect((applied.data as Json).changedEntities).toBe(12);
    workspace().sync();
    const check = workspace().json(["check"], {
      rules: ["strict-fact-shape", "domain-contradictions", "no-dangling-refs"],
    });
    expect((check.data as Json).violations).toEqual([]);
    const status = workspace().json(["status"], {});
    expect(status.status).toBe("success");
    expect((status.data as Json).syncState).toBe("fresh");
  }, 120_000);

  test("conditional claims and obligations naming a referent apply with the advisor's roles", () => {
    const plan = planClaims([
      "Deleting an annotation must clear any active, editing, or draft state that refers to it.",
      "If microphone access fails, the editor must present an error instead of silently pretending to record.",
    ]);
    expect(plan.status).toBe("ready");
    expect(plan.suppressedCandidates).toEqual([]);
    const roles = (plan.actions as { payload: UpsertInput }[])
      .filter((action) => action.payload.type === "req")
      .map(
        (action) =>
          (
            action.payload.properties as {
              semantic_inventory: { role: string }[];
            }
          ).semantic_inventory[0]?.role,
      );
    expect(roles.sort()).toEqual(["condition", "normative"]);
    const applied = workspace().json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(applied.status).toBe("success");
    expect((applied.data as Json).outcome).toBe("applied");
    workspace().sync();
    const check = workspace().json(["check"], {
      rules: ["strict-fact-shape", "domain-contradictions", "no-dangling-refs"],
    });
    expect((check.data as Json).violations).toEqual([]);
    expect(
      (
        workspace().json(["query"], { type: "req", fields: "full" })
          .data as Json
      ).entities,
    ).toHaveLength(2);
  }, 120_000);

  test("a plan bound to a synced journal snapshot applies without weakening freshness", () => {
    const plan = planClaims(["Loans must retain a due date."], true);
    expect((plan.expected as Json).kbSnapshotId).toMatch(
      /^generation-[0-9-]+:[0-9]+$/,
    );
    const applied = workspace().json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(applied.status).toBe("success");
    const rows = (
      workspace().json(["query"], { type: "req", fields: "full" }).data as Json
    ).entities as Json[];
    expect(rows.some((row) => row.text_ref === "spec:claim:1")).toBe(true);
  }, 120_000);

  test("a journal revision changed after planning still rejects the original plan", () => {
    const plan = planClaims(["Loans must retain a due date."], true);
    workspace().json(["upsert"], {
      type: "fact",
      id: "FACT-lending-observation",
      properties: {
        title: "Lending desk observation",
        status: "active",
        fact_kind: "observation",
      },
    });
    const applied = workspace().json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(applied.status).toBe("error");
    expect((applied.error as Json).message).toContain(
      "KB snapshot changed since planning",
    );
    expect(
      (
        workspace().json(["query"], { type: "req", fields: "full" })
          .data as Json
      ).entities,
    ).toEqual([]);
  }, 120_000);

  test("model-requirement returns writable and applicable polarity claims", () => {
    ws = createConsumerWorkspace("kibi-model-writes-");
    const result = ws.json(["model-requirement"], {
      text: "Users must be able to export reports as CSV.",
      source: "product-spec",
    });
    const steps = (result.data as Json).applyPlan as UpsertInput[];
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      expect(() => validateUpsertInput(step, new Date())).not.toThrow();
      expect(ws.json(["upsert"], step as unknown as Json).status).toBe(
        "success",
      );
    }
  }, 120_000);

  test("tampered valid-hash plans are refused before journal creation", () => {
    const original = planClaims(["Telemetry must be disabled."]);
    const actions = original.actions as { payload: UpsertInput }[];
    const broken = {
      ...original,
      actions: actions.map((action, index) =>
        index === 1
          ? {
              ...action,
              payload: {
                ...action.payload,
                properties: {
                  ...action.payload.properties,
                  value_bool: undefined,
                },
              },
            }
          : action,
      ),
    };
    const serializable = JSON.parse(JSON.stringify(broken));
    const plan = { ...serializable, planHash: bootstrapPlanHash(serializable) };
    const result = workspace().json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(result.status).toBe("error");
    expect(result.error).toMatchObject({
      code: "BOOTSTRAP_PLAN_INVALID",
      retryable: false,
    });
    expect(workspace().json(["query"], { type: "fact" }).data).toMatchObject({
      entities: [],
    });
  }, 120_000);
});

// executable_for TEST-KIBI-BOOTSTRAP-PLAN-APPLY
test("require and forbid on one property are detected as a polarity contradiction", () => {
  const plan = planClaims([
    "Exports must include headers.",
    "Exports must not include headers.",
  ]);
  const applied = workspace().json(["apply-plan"], {
    plan,
    approvedPlanHash: plan.planHash,
  });
  expect(applied.status).toBe("error");
  expect((applied.data as Json).outcome).toBe("rejected");
  expect(JSON.stringify(applied)).toContain("Polarity conflict");
  const status = workspace().json(["status"], {});
  expect(
    ((status.data as Json).bootstrap as Json).incompleteApplications,
  ).toContainEqual(
    expect.objectContaining({
      state: "rejected",
      // Both claims constrain one shared subject fact, so the second
      // requirement is rejected after four writes.
      appliedActions: 4,
      nextOperation: "kb_plan_bootstrap",
    }),
  );
  // The writer correctly refuses a contradictory requirement. Compile the
  // complete authored-source fixture to exercise the checker's witness too.
  const requirement = (plan.actions as { payload: UpsertInput }[])
    .map((row) => row.payload)
    .filter((row) => row.type === "req")
    .at(-1);
  if (!requirement) throw new Error("Expected a planned requirement");
  const edges = {
    links: (requirement.relationships ?? []).map((edge) => ({
      type: edge.type,
      target: edge.to,
    })),
  };
  workspace().write(
    `.kb/requirements/${requirement.id}.md`,
    `---\n${dumpYaml({ id: requirement.id, type: "req", ...requirement.properties, ...edges })}---\n`,
  );
  workspace().sync();
  const check = workspace().json(["check"], {
    rules: ["domain-contradictions"],
  });

  expect((check.data as Json).violations).not.toEqual([]);
}, 120_000);

// executable_for TEST-KIBI-BOOTSTRAP-PLAN-APPLY
test("schema 6 polarity-only facts migrate strictly without changing IDs or bodies", () => {
  ws = createConsumerWorkspace("kibi-polarity-migration-");
  const manifest = JSON.parse(ws.read(".kb/manifest.json"));
  ws.write(
    ".kb/manifest.json",
    JSON.stringify({ ...manifest, schemaVersion: 6 }),
  );
  const body = "\n# Original body\n\nKeep **these bytes** and the citation.\n";
  for (const polarity of ["require", "forbid"])
    ws.write(
      `.kb/facts/FACT-${polarity}.md`,
      `---\nid: FACT-${polarity}\ntype: fact\ntitle: Legacy ${polarity}\nstatus: active\nfact_kind: property_value\nsubject_key: exports\nproperty_key: headers\npolarity: ${polarity}\n---${body}`,
    );
  ws.stage();
  const before = ws.kibi(["sync"]);
  expect(before.status).toBe(1);
  expect(before.stderr).toContain("missing value field");
  ws.text(["migrate", "--yes"]);
  ws.sync();
  expect(JSON.parse(ws.read(".kb/manifest.json")).schemaVersion).toBe(
    LATEST_KB_SCHEMA_VERSION,
  );
  for (const polarity of ["require", "forbid"]) {
    const source = ws.read(`.kb/facts/FACT-${polarity}.md`);
    expect(source.endsWith(`---${body}`)).toBe(true);
    expect(source).toContain("value_bool: true");
    const entity = (
      (ws.json(["query"], { id: `FACT-${polarity}` }).data as Json)
        .entities as Json[]
    )[0];
    expect(entity).toMatchObject({
      id: `FACT-${polarity}`,
      polarity,
      operator: "eq",
      value_type: "bool",
      value_bool: true,
    });
  }
  expect(
    (ws.json(["check"], { rules: ["strict-fact-shape"] }).data as Json).count,
  ).toBe(0);
  const first = ws.read(".kb/facts/FACT-require.md");
  ws.text(["migrate", "--yes"]);
  expect(ws.read(".kb/facts/FACT-require.md")).toBe(first);
}, 120_000);

test("claims about one subject from two sources share one subject fact", () => {
  ws = createConsumerWorkspace("kibi-bootstrap-shared-subject-");
  const sources = ["handoff", "ticket"].map((id) => ({
    id,
    title: `Report exporter ${id}`,
    kind: "specification",
    locator: `https://example.com/${id}`,
    authority: "authoritative",
    component: "exporter",
  }));
  const claims = [
    ["handoff", "Exporting a report must keep the active filters."],
    ["ticket", "Exporting a report must show the saved file."],
  ].map(([sourceId, statement]) => ({
    sourceId,
    statement,
    reference: `${sourceId}-1`,
    excerpt: statement,
  }));
  const planned = () =>
    (
      workspace().json(["plan-bootstrap"], {
        bootstrapContext: {
          projectSummary: "A report exporter.",
          verificationAnchors: ["bun test"],
          knowledgeSources: sources,
          intentClaims: claims,
        },
      }).data as Json
    ).plan as Json;
  const plan = planned();
  expect(plan.status).toBe("ready");
  const payloads = (plan.actions as { payload: Json }[]).map(
    (action) => action.payload,
  );
  const props = (payload: Json) => payload.properties as Json;
  const subjects = payloads.filter(
    (payload) => props(payload).fact_kind === "subject",
  );
  expect(subjects).toHaveLength(1);
  const [subject] = subjects;
  expect(props(subject as Json).subject_key).toBe(
    "exporter.exporting_a_report",
  );
  expect(props(subject as Json).tags).toEqual(
    expect.arrayContaining([
      "provenance:handoff-handoff-1",
      "provenance:ticket-ticket-1",
    ]),
  );
  const constrains = payloads
    .filter((payload) => payload.type === "req")
    .flatMap((payload) => payload.relationships as Json[])
    .filter((relationship) => relationship.type === "constrains");
  expect(constrains).toHaveLength(2);
  expect(new Set(constrains.map((relationship) => relationship.to))).toEqual(
    new Set([(subject as Json).id]),
  );
  const shared = (plan.diagnostics as string[]).filter((line) =>
    line.startsWith("subject-key-shared:"),
  );
  expect(shared).toHaveLength(1);
  expect(shared[0]).toContain("exporter.exporting_a_report");
  expect(shared[0]).toContain("handoff:handoff-1");
  expect(shared[0]).toContain("ticket:ticket-1");
  // Planning the same context again yields the same plan.
  expect(planned().planHash).toBe(plan.planHash);

  const applied = workspace().json(["apply-plan"], {
    plan,
    approvedPlanHash: plan.planHash,
  });
  expect((applied.data as Json).outcome).toBe("applied");
  workspace().sync();
  const check = workspace().json(["check"], {}).data as Json;
  const rules = [
    ...((check.violations ?? []) as Json[]),
    ...((check.qualityDiagnostics ?? []) as Json[]),
  ].map((finding) => String(finding.rule ?? finding.id));
  expect(rules.filter((rule) => rule.includes("subject-key-identity"))).toEqual(
    [],
  );
}, 120_000);
