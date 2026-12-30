import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  adviseProse,
  createConsumerWorkspace,
  doc,
  semanticFrontMatter,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const SUBJECT = "gadget.write_route";

function requirement(
  workspace: ConsumerWorkspace,
  id: string,
  statement: string,
  status = "open",
  subject = SUBJECT,
): string {
  const { contract, propositions } = adviseProse(workspace, statement);
  const entries = propositions.map((proposition) => ({
    ...proposition,
    status: "ontology_gap",
    subjects: [subject],
  }));
  return doc(
    `
id: ${id}
title: ${statement}
type: req
status: ${status}
priority: should
origin:
  kind: agent
${semanticFrontMatter(statement, contract, entries)}`,
    statement,
  );
}

const EVIDENCE = "Every write route records who asked for the write.";
const FIRMNESS = "Every write route refuses an overwrite of a firm record.";
const BULK = "The bulk route applies a list of writes in one call.";

const ROUTES = `export function writeOne(record: string, caller: string): string {
  return \`\${caller}:\${record}\`;
}

export function refuseFirmOverwrite(firm: boolean): void {
  if (firm) throw new Error("firm");
}
`;

const BULK_SOURCE = `export function bulkWrite(records: string[]): number {
  return records.length;
}
`;

function manifest(
  withBulk: boolean,
  bulkFile = "src/bulk.ts",
  bulkStatus?: string,
  bulkRequirement = "REQ-bulk-write",
): string {
  const entries = [
    ["SYM-write-one", "writeOne", "src/routes.ts", "REQ-write-evidence"],
    [
      "SYM-refuse-firm",
      "refuseFirmOverwrite",
      "src/routes.ts",
      "REQ-write-firmness",
    ],
    ...(withBulk
      ? [["SYM-bulk-write", "bulkWrite", bulkFile, bulkRequirement]]
      : []),
  ];
  return [
    "symbols:",
    ...entries.flatMap(([id, title, file, req]) => [
      `  - id: ${id}`,
      `    title: ${title}`,
      `    sourceFile: ${file}`,
      ...(id === "SYM-bulk-write" && bulkStatus !== undefined
        ? [`    status: ${bulkStatus}`]
        : []),
      "    relationships:",
      "      - type: implements",
      `        target: ${req}`,
      ...(id === "SYM-bulk-write"
        ? ["      - type: covered_by", "        target: TEST-bulk-write"]
        : []),
    ]),
    "",
  ].join("\n");
}

const SUBJECT_FACT = doc(
  `
id: FACT-SUBJ-gadget-write-route
title: Gadget write routes
type: fact
status: active
fact_kind: subject
subject_key: ${SUBJECT}`,
  "A write route is any entry point that stores a gadget record on the caller's behalf, whether it takes one record or many.",
);

const TEST_DOC = doc(
  "id: TEST-bulk-write\ntitle: Bulk write test\ntype: test\nstatus: active\nverification_scope: unit",
  "Writes three records through the bulk route.",
);

function baseWorkspace(): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-sibling-rules-");
  ws = workspace;
  workspace.write("src/routes.ts", ROUTES);
  workspace.write(
    ".kb/requirements/REQ-write-evidence.md",
    requirement(workspace, "REQ-write-evidence", EVIDENCE),
  );
  workspace.write(
    ".kb/requirements/REQ-write-firmness.md",
    requirement(workspace, "REQ-write-firmness", FIRMNESS),
  );
  workspace.write(".kb/tests/TEST-bulk-write.md", TEST_DOC);
  workspace.write(".kb/facts/FACT-SUBJ-gadget-write-route.md", SUBJECT_FACT);
  workspace.write(".kb/symbols.yaml", manifest(false));
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  return workspace;
}

/** The commit that adds the bulk route and links it to its own requirement. */
function addBulkRoute(workspace: ConsumerWorkspace) {
  workspace.write("src/bulk.ts", BULK_SOURCE);
  workspace.write(
    ".kb/requirements/REQ-bulk-write.md",
    requirement(workspace, "REQ-bulk-write", BULK),
  );
  workspace.write(".kb/symbols.yaml", manifest(true));
  workspace.git("add", "-A");
}

function siblingFindings(workspace: ConsumerWorkspace): Json[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter((entry) =>
    String(entry.id).startsWith("sibling_rule_"),
  );
}

function verdicts(
  workspace: ConsumerWorkspace,
  reviews: readonly Json[],
  extra: Json = {},
) {
  return workspace.json(["review-firm-edit"], { reviews, ...extra });
}

const holds = (testId = "TEST-bulk-write"): Json => ({
  requirementId: "REQ-write-evidence",
  sourceFile: "src/bulk.ts",
  symbol: "bulkWrite",
  verdict: "sibling_holds",
  testId,
  note: "bulkWrite records the caller of every record it writes.",
});

const notApplicable = (note: string): Json => ({
  requirementId: "REQ-write-firmness",
  sourceFile: "src/bulk.ts",
  symbol: "bulkWrite",
  verdict: "sibling_not_applicable",
  note,
});

function errorMessage(result: Json): string {
  return String((result as { error?: { message?: string } }).error?.message);
}

describe("sibling rules of new code through the real CLI", () => {
  test("a commit that links new code is refused until every sibling has a current verdict", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);

    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      entityId: "SYM-bulk-write",
      files: ["src/bulk.ts"],
    });
    const message = String(finding?.message);
    expect(message).toContain("REQ-write-evidence");
    expect(message).toContain("REQ-write-firmness");
    expect(message).toContain(EVIDENCE.replace(/\.$/, ""));
    expect(String(finding?.suggestion)).toContain("kibi review-firm-edit");
    expect(
      (finding?.evidence as { nextActions: Json[] }).nextActions[0],
    ).toMatchObject({
      operation: "kb_review_firm_edit",
      required: true,
    });

    // A reason that says nothing is refused, and so is a test that does not
    // cover the symbol; nothing is written.
    const short = verdicts(workspace, [notApplicable("not relevant here")]);
    expect(short.status).toBe("error");
    expect(errorMessage(short)).toContain("at least 6 words");
    const unlinked = verdicts(workspace, [holds("TEST-nowhere")]);
    expect(unlinked.status).toBe("error");
    expect(errorMessage(unlinked)).toContain("not a test");
    expect(siblingFindings(workspace)).toHaveLength(1);

    const recorded = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", ".kb/sibling-reviews");
    expect(siblingFindings(workspace)).toEqual([]);

    // Editing the code after the verdict stales it.
    workspace.write(
      "src/bulk.ts",
      BULK_SOURCE.replace("records.length", "records.length + 0"),
    );
    workspace.git("add", "src/bulk.ts");
    const [stale] = siblingFindings(workspace);
    expect(String(stale?.message)).toContain("the code changed after");
    expect(
      (stale?.evidence as { siblings: Json[] }).siblings.map(
        (entry) => entry.state,
      ),
    ).toEqual(["code-changed", "code-changed"]);
  }, 180_000);

  test("a refused holds or non-sibling review says which verdict or sibling to send", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    // Without its agent origin the implemented requirement is firm.
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK).replace(
        /origin:\n {2}kind: agent\n/,
        "",
      ),
    );
    workspace.git("add", "-A");

    expect(workspace.text(["review-firm-edit", "--help"])).toContain(
      "holds (confirms contradicted/assumption;",
    );

    const onBulk = {
      requirementId: "REQ-bulk-write",
      sourceFile: "src/bulk.ts",
      symbol: "bulkWrite",
      note: "The bulk route applies the whole list in one call.",
    };
    const unconfirmable = verdicts(workspace, [
      { ...onBulk, verdict: "holds", requestQuote: "keep it" },
    ]);
    expect(unconfirmable.status).toBe("error");
    expect(errorMessage(unconfirmable)).toContain(
      "holds only confirms an open contradiction or assumption",
    );
    const [neutral] = unconfirmable.nextActions as Json[];
    expect(neutral).toMatchObject({
      operation: "kb_review_firm_edit",
      input: {
        reviews: [
          {
            verdict: "<keeps | changes | contradicted>",
            statementVersion: expect.stringMatching(/^[0-9a-f]{8}$/),
          },
        ],
      },
    });
    expect(String(neutral?.reason)).toStartWith("Not ready to send");

    const stranger = verdicts(workspace, [
      { ...onBulk, verdict: "sibling_not_applicable" },
    ]);
    expect(stranger.status).toBe("error");
    expect(errorMessage(stranger)).toContain(
      "REQ-bulk-write is not a sibling rule of bulkWrite: the siblings are REQ-write-evidence, REQ-write-firmness.",
    );
    const [named] = stranger.nextActions as Json[];
    expect(JSON.stringify(named)).toContain(
      "<one of REQ-write-evidence, REQ-write-firmness>",
    );
  }, 180_000);

  test("a refused sibling review in a batch is retried with every review and dryRun", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    workspace.git("add", "-A");

    const stranger = {
      ...notApplicable("Bulk writes never touch firm records at all here."),
      requirementId: "REQ-bulk-write",
    };
    const refused = verdicts(workspace, [holds(), stranger], { dryRun: true });
    expect(errorMessage(refused)).toContain(
      "REQ-bulk-write is not a sibling rule of bulkWrite",
    );
    const [retry] = refused.nextActions as { input: Json; reason: string }[];
    expect(retry?.input).toEqual({
      dryRun: true,
      reviews: [
        holds(),
        {
          ...stranger,
          requirementId: "<one of REQ-write-evidence, REQ-write-firmness>",
        },
      ],
    });
    expect(retry?.reason).toStartWith("Not ready to send");

    // Filled in and sent back, the dry run records nothing.
    const filled = workspace.json(["review-firm-edit"], {
      ...retry?.input,
      reviews: [holds(), { ...stranger, requirementId: "REQ-write-firmness" }],
    });
    expect(filled.status).not.toBe("error");
    expect(existsSync(path.join(workspace.root, ".kb/sibling-reviews"))).toBe(
      false,
    );
  }, 180_000);

  test("several refused sibling reviews get one retry with every review and dryRun", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    workspace.git("add", "-A");

    const stranger = {
      ...notApplicable("Bulk writes never touch firm records at all here."),
      requirementId: "REQ-bulk-write",
    };
    const untested = { ...holds(), testId: "TEST-nope" };
    const short = notApplicable("not ours");
    const refused = verdicts(workspace, [stranger, untested, short], {
      dryRun: true,
    });
    const [retry] = refused.nextActions as { input: Json; reason: string }[];
    expect(retry?.input).toEqual({
      dryRun: true,
      reviews: [
        {
          ...stranger,
          requirementId: "<one of REQ-write-evidence, REQ-write-firmness>",
        },
        { ...untested, testId: "<a TEST id the symbol is covered_by>" },
        {
          ...short,
          note: "<why the rule does not apply, in at least 6 words>",
        },
      ],
    });
    expect(retry?.reason).toStartWith("Not ready to send");
  }, 180_000);

  test("code added under a retired status is judged, and so is code a later commit revives", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    addBulkRoute(workspace);
    workspace.write(
      ".kb/symbols.yaml",
      manifest(true, "src/bulk.ts", "deprecated"),
    );
    workspace.git("add", "-A");
    // A retired status does not hide new code from the gate.
    expect(siblingFindings(workspace)).toHaveLength(1);
    workspace.git("commit", "-q", "-m", "retired bulk route");

    // Dropping the status makes the links new again.
    workspace.write(".kb/symbols.yaml", manifest(true));
    workspace.git("add", "-A");
    const [revived, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(revived).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-bulk-write",
    });
    workspace.git("commit", "-q", "-m", "revived bulk route");

    // The range judges the same two commits, and the second alone.
    for (const base of ["main", "HEAD~1"]) {
      const ranged = workspace.kibi([
        "check",
        "--changed",
        "--base",
        base,
        "--json",
      ]);
      expect(ranged.status).toBe(1);
      expect(ranged.stdout).toContain("sibling_rule_unreviewed");
    }
  }, 240_000);

  test("one commit that revives a retired symbol and rewrites its body is judged", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    workspace.write(
      ".kb/symbols.yaml",
      manifest(true, "src/bulk.ts", "archived"),
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "archived bulk route");

    workspace.write(".kb/symbols.yaml", manifest(true));
    workspace.write(
      "src/bulk.ts",
      BULK_SOURCE.replace("records.length", "records.filter(Boolean).length"),
    );
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      entityId: "SYM-bulk-write",
    });
    const recorded = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", ".kb/sibling-reviews");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 240_000);

  test("code linked to a retired requirement is judged, and so is the requirement's revival", () => {
    for (const retiredStatus of ["deprecated", "archived"]) {
      const workspace = baseWorkspace();
      workspace.git("checkout", "-qb", `topic-${retiredStatus}`);
      workspace.write("src/bulk.ts", BULK_SOURCE);
      workspace.write(
        ".kb/requirements/REQ-bulk-write.md",
        requirement(workspace, "REQ-bulk-write", BULK, retiredStatus),
      );
      workspace.write(".kb/symbols.yaml", manifest(true));
      workspace.git("add", "-A");
      // A retired requirement does not hide new code from the gate.
      const [finding, ...more] = siblingFindings(workspace);
      expect(more).toEqual([]);
      expect(finding).toMatchObject({
        id: "sibling_rule_unreviewed",
        entityId: "SYM-bulk-write",
      });
      expect(String(finding?.message)).toContain("REQ-write-evidence");
      expect(String(finding?.message)).toContain("REQ-write-firmness");
    }
  }, 240_000);

  test("relinking unedited code to a requirement with siblings is judged, at the commit and in a range", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    // The code is first linked to a requirement that has no siblings.
    workspace.write("src/bulk.ts", BULK_SOURCE);
    workspace.write(
      ".kb/requirements/REQ-lonely.md",
      requirement(
        workspace,
        "REQ-lonely",
        "The bulk route counts the records it writes.",
        "open",
        "other.subject",
      ),
    );
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK),
    );
    workspace.write(
      ".kb/symbols.yaml",
      manifest(true, "src/bulk.ts", undefined, "REQ-lonely"),
    );
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git(
      "commit",
      "-q",
      "-m",
      "link bulk route to its own requirement",
    );

    // Only the manifest changes: the code now implements a requirement with siblings.
    workspace.write(".kb/symbols.yaml", manifest(true));
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      entityId: "SYM-bulk-write",
    });
    expect(String(finding?.message)).toContain("REQ-write-evidence");
    expect(String(finding?.message)).toContain("REQ-write-firmness");
    workspace.git("commit", "-q", "-m", "relink bulk route");
    const ranged = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "HEAD~1",
      "--json",
    ]);
    expect(ranged.status).toBe(1);
    expect(ranged.stdout).toContain("sibling_rule_unreviewed");
  }, 240_000);

  test("moving a linked symbol to another file adds no new link", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    addBulkRoute(workspace);
    const recorded = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "bulk route");
    // Only the manifest's coordinates change: the link is the one already judged.
    workspace.git("mv", "src/bulk.ts", "src/bulk-moved.ts");
    workspace.write(".kb/symbols.yaml", manifest(true, "src/bulk-moved.ts"));
    workspace.git("add", "-A");
    const found = siblingFindings(workspace);
    // The symbol is asked about as moved code, not as a new link.
    expect(found).toHaveLength(1);
    expect(String(found[0]?.message)).toContain("edits bulkWrite");
    expect(String(found[0]?.message)).toContain("moved or was renamed");
  }, 240_000);

  /** A manifest where the symbol was re-recorded under a new id and name. */
  function renamedManifest(file = "src/bulk.ts"): string {
    return manifest(true, file)
      .replace(/SYM-bulk-write/g, "SYM-bulk-write-all")
      .replace(/bulkWrite/g, "bulkWriteAll");
  }

  test("a rename recorded as a new symbol record is not a new link, and is paired with its predecessor", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    // writeOne has no verdicts: renaming it adds no finding.
    workspace.write(
      "src/routes.ts",
      ROUTES.replace(/writeOne/g, "writeSingle"),
    );
    workspace.write(
      ".kb/symbols.yaml",
      manifest(false)
        .replace(/SYM-write-one/g, "SYM-write-single")
        .replace(/writeOne/g, "writeSingle"),
    );
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 240_000);

  test("a renamed symbol with verdicts is asked to record them again, and its old verdict files go", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    addBulkRoute(workspace);
    const first = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(first.status).toBe("success");
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "bulk route");

    workspace.write(
      "src/bulk.ts",
      BULK_SOURCE.replace("bulkWrite", "bulkWriteAll"),
    );
    workspace.write(".kb/symbols.yaml", renamedManifest());
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(String(finding?.message)).toContain("edits bulkWriteAll");
    expect(String(finding?.message)).toContain(
      "the code changed after the verdict",
    );

    const recorded = verdicts(workspace, [
      { ...holds(), symbol: "bulkWriteAll" },
      {
        ...notApplicable(
          "The bulk route writes only draft records, never a firm record.",
        ),
        symbol: "bulkWriteAll",
      },
    ]);
    expect(recorded.status).toBe("success");
    const files = (requirement: string) =>
      workspace
        .git(
          "ls-files",
          "--others",
          "--cached",
          `.kb/sibling-reviews/${requirement}`,
        )
        .split("\n")
        .filter((file) => file !== "");
    for (const requirement of ["REQ-write-evidence", "REQ-write-firmness"])
      expect(
        files(requirement).filter((file) =>
          existsSync(path.join(workspace.root, file)),
        ),
      ).toHaveLength(1);
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 240_000);

  test("a retitled symbol record is a rename of the same code, or another function under the old record", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    const retitled = (name: string) =>
      manifest(false).replace(/writeOne/g, name);
    // The same code under a new name, keeping the record's id.
    workspace.write(
      "src/routes.ts",
      ROUTES.replace(/writeOne/g, "writeSingle"),
    );
    workspace.write(".kb/symbols.yaml", retitled("writeSingle"));
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "rename the write route");
    expect(
      workspace.kibi(["check", "--changed", "--base", "HEAD~1", "--json"])
        .stdout,
    ).not.toContain("sibling_rule_unreviewed");

    // Another function under the same record is new code.
    workspace.write(
      "src/routes.ts",
      ROUTES.replace(/export function writeOne[\s\S]*?\n}\n\n/, "").concat(
        "\nexport function purgeAllGadgets(store: Map<string, string>): number {\n  const n = store.size;\n  store.clear();\n  return n;\n}\n",
      ),
    );
    workspace.write(".kb/symbols.yaml", retitled("purgeAllGadgets"));
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-write-one",
    });
    expect(String(finding?.message)).toContain("links purgeAllGadgets in");
    workspace.git("commit", "-q", "-m", "replace the write route");
    const ranged = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "HEAD~1",
      "--json",
    ]);
    expect(ranged.stdout).toContain("sibling_rule_unreviewed");
  }, 240_000);

  describe("renaming a method or its class", () => {
    const STORE = `export class GadgetStore {
  write(record: string, caller: string): string {
    return \`\${caller}:\${record}\`;
  }
}
`;
    const records = (cls: string, method: string, id = "SYM-store-write") =>
      `  - id: SYM-gadget-store\n    title: ${cls}\n    sourceFile: src/store.ts\n  - id: ${id}\n    title: ${cls}.${method}\n    sourceFile: src/store.ts\n    relationships:\n      - type: implements\n        target: REQ-write-evidence\n`;
    function storeWorkspace(): ConsumerWorkspace {
      const workspace = baseWorkspace();
      workspace.git("checkout", "-qb", "topic");
      workspace.write("src/store.ts", STORE);
      workspace.write(
        ".kb/symbols.yaml",
        `${manifest(false)}${records("GadgetStore", "write")}`,
      );
      workspace.git("add", "-A");
      workspace.git("commit", "-q", "-m", "store");
      return workspace;
    }
    const renamed = (
      workspace: ConsumerWorkspace,
      source: string,
      cls: string,
      method: string,
      id?: string,
    ) => {
      workspace.write("src/store.ts", source);
      workspace.write(
        ".kb/symbols.yaml",
        `${manifest(false)}${records(cls, method, id)}`,
      );
      workspace.git("add", "-A");
    };
    const clean = (workspace: ConsumerWorkspace) => {
      expect(siblingFindings(workspace)).toEqual([]);
      workspace.git("commit", "-q", "-m", "rename");
      expect(
        workspace.kibi(["check", "--changed", "--base", "HEAD~1", "--json"])
          .stdout,
      ).not.toContain("sibling_rule_unreviewed");
    };

    test("a class rename keeps the links of its methods", () => {
      const workspace = storeWorkspace();
      renamed(
        workspace,
        STORE.replace(/GadgetStore/g, "GadgetRepo"),
        "GadgetRepo",
        "write",
      );
      clean(workspace);
    }, 240_000);

    test("a method rename keeps its links, whether the record keeps its id or not", () => {
      const workspace = storeWorkspace();
      renamed(
        workspace,
        STORE.replace("write(", "writeRecord("),
        "GadgetStore",
        "writeRecord",
      );
      clean(workspace);
      const fresh = storeWorkspace();
      renamed(
        fresh,
        STORE.replace("write(", "writeRecord("),
        "GadgetStore",
        "writeRecord",
        "SYM-store-write-record",
      );
      clean(fresh);
    }, 480_000);

    test("a rename beside another edit in the file is still a rename", () => {
      const workspace = baseWorkspace();
      workspace.git("checkout", "-qb", "topic");
      workspace.write(
        "src/routes.ts",
        ROUTES.replace(/writeOne/g, "writeRecord").replace(
          '"firm"',
          '"firm record"',
        ),
      );
      workspace.write(
        ".kb/symbols.yaml",
        manifest(false).replace(/writeOne/g, "writeRecord"),
      );
      workspace.git("add", "-A");
      clean(workspace);
    }, 240_000);
  });

  test("a removed function and an unrelated new one in the same file are new code, at the commit and in a range", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    workspace.write(
      "src/routes.ts",
      `${ROUTES.replace(
        /export function writeOne[\s\S]*?\n}\n\n/,
        "",
      )}\nexport function purgeAllGadgets(store: Map<string, string>): number {\n  const n = store.size;\n  store.clear();\n  return n;\n}\n`,
    );
    workspace.write(
      ".kb/symbols.yaml",
      manifest(false)
        .replace(/SYM-write-one/g, "SYM-purge-all-gadgets")
        .replace(/writeOne/g, "purgeAllGadgets"),
    );
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-purge-all-gadgets",
    });
    expect(String(finding?.message)).toContain("links purgeAllGadgets in");
    workspace.git("commit", "-q", "-m", "replace the write route");
    const ranged = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "HEAD~1",
      "--json",
    ]);
    expect(ranged.stdout).toContain("sibling_rule_unreviewed");
  }, 240_000);

  test("recording verdicts after a file rename and a re-created symbol removes the old verdict files", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    // Padding keeps git's rename detection sure of the moved file.
    const padded = (name: string) =>
      `${"// padding line that keeps the file recognisable as a rename\n".repeat(12)}${BULK_SOURCE.replace("bulkWrite", name)}`;
    workspace.write("src/bulkwrite.ts", padded("bulkWrite"));
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK),
    );
    workspace.write(".kb/symbols.yaml", manifest(true, "src/bulkwrite.ts"));
    workspace.git("add", "-A");
    const first = verdicts(workspace, [
      { ...holds(), sourceFile: "src/bulkwrite.ts" },
      {
        ...notApplicable(
          "The bulk route writes only draft records, never a firm record.",
        ),
        sourceFile: "src/bulkwrite.ts",
      },
    ]);
    expect(first.status).toBe("success");
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "bulk route");

    workspace.git("mv", "src/bulkwrite.ts", "src/bulkmoved.ts");
    workspace.write("src/bulkmoved.ts", padded("bulkWriteAll"));
    workspace.write(".kb/symbols.yaml", renamedManifest("src/bulkmoved.ts"));
    workspace.git("add", "-A");
    const recorded = verdicts(workspace, [
      { ...holds(), symbol: "bulkWriteAll", sourceFile: "src/bulkmoved.ts" },
      {
        ...notApplicable(
          "The bulk route writes only draft records, never a firm record.",
        ),
        symbol: "bulkWriteAll",
        sourceFile: "src/bulkmoved.ts",
      },
    ]);
    expect(recorded.status).toBe("success");
    for (const requirement of ["REQ-write-evidence", "REQ-write-firmness"]) {
      const directory = path.join(
        workspace.root,
        ".kb/sibling-reviews",
        requirement,
      );
      expect(readdirSync(directory)).toHaveLength(1);
    }
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 240_000);

  test("a removed function and an unrelated new one in another file are not a rename", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    addBulkRoute(workspace);
    workspace.git("commit", "-q", "-m", "bulk route");
    workspace.git("rm", "-q", "src/bulk.ts");
    workspace.write(
      "src/other.ts",
      BULK_SOURCE.replace("bulkWrite", "bulkWriteAll"),
    );
    workspace.write(".kb/symbols.yaml", renamedManifest("src/other.ts"));
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-bulk-write-all",
    });
    expect(String(finding?.message)).toContain(
      "links bulkWriteAll in src/other.ts to",
    );
  }, 240_000);

  test("a requirement revived after its code was linked makes the link new", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    workspace.write("src/bulk.ts", BULK_SOURCE);
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK, "deprecated"),
    );
    workspace.write(".kb/symbols.yaml", manifest(true));
    workspace.git("add", "-A");
    const recorded = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", ".kb/sibling-reviews");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "deprecated bulk route");

    // Only the status changes: the link was judged, so it needs no new verdict.
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK),
    );
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "revived requirement");
  }, 240_000);

  test("a requirement revived without a verdict for its code is refused, at the commit and in a range", () => {
    const workspace = baseWorkspace();
    workspace.git("checkout", "-qb", "topic");
    // The retired requirement is on main, with its code already linked.
    workspace.write("src/bulk.ts", BULK_SOURCE);
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK, "archived"),
    );
    workspace.write(".kb/symbols.yaml", manifest(true));
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "archived bulk requirement");
    workspace.git("checkout", "-q", "-b", "revive");
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK),
    );
    workspace.git("add", "-A");
    const [finding, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-bulk-write",
    });
    workspace.git("commit", "-q", "-m", "revive bulk requirement");
    const ranged = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "HEAD~1",
      "--json",
    ]);
    expect(ranged.status).toBe(1);
    expect(ranged.stdout).toContain("sibling_rule_unreviewed");
  }, 240_000);

  test("a requirement that is not a sibling of the symbol is refused", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    const refused = verdicts(workspace, [
      { ...holds(), requirementId: "REQ-bulk-write" },
    ]);
    expect(refused.status).toBe("error");
    expect(errorMessage(refused)).toContain("is not a sibling rule");
  }, 180_000);

  test("symbols the base commit already had are not judged", () => {
    const workspace = baseWorkspace();
    workspace.write("src/routes.ts", `${ROUTES}// touched\n`);
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 180_000);

  test("a closed sibling is still listed", () => {
    const workspace = baseWorkspace();
    workspace.write(
      ".kb/requirements/REQ-write-firmness.md",
      requirement(workspace, "REQ-write-firmness", FIRMNESS).replace(
        "status: open",
        "status: closed",
      ),
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "close firmness");
    addBulkRoute(workspace);
    const [finding] = siblingFindings(workspace);
    expect(String(finding?.message)).toContain("REQ-write-firmness");
    expect(String(finding?.message)).toContain("REQ-write-evidence");
  }, 180_000);

  test("a requirement kept in a nested file with another name can be reviewed and clears the gate", () => {
    const workspace = baseWorkspace();
    workspace.git("mv", ".kb/requirements/REQ-write-evidence.md", "x.md");
    workspace.write(
      ".kb/requirements/team/write-evidence-rule.md",
      workspace.read("x.md"),
    );
    workspace.git("rm", "-q", "-f", "x.md");
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "move evidence");
    addBulkRoute(workspace);
    expect(siblingFindings(workspace)).toHaveLength(1);
    const recorded = verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", ".kb/sibling-reviews");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 180_000);

  test("a later commit that edits the reviewed code asks again, and one that leaves it alone does not", () => {
    const workspace = baseWorkspace();
    addBulkRoute(workspace);
    verdicts(workspace, [
      holds(),
      notApplicable(
        "The bulk route writes only draft records, never a firm record.",
      ),
    ]);
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "bulk route");

    workspace.write("src/routes.ts", `${ROUTES}// touched\n`);
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "unrelated");

    workspace.write(
      "src/bulk.ts",
      BULK_SOURCE.replace("records.length", "records.filter(Boolean).length"),
    );
    workspace.git("add", "src/bulk.ts");
    const [stale, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(String(stale?.message)).toContain("edits bulkWrite");
    expect(String(stale?.message)).toContain("the code changed after");
  }, 180_000);

  function reviewedAndCommitted(
    workspace: ConsumerWorkspace,
    file = "src/bulk.ts",
  ) {
    addBulkRoute(workspace);
    const recorded = verdicts(workspace, [
      { ...holds(), sourceFile: file },
      {
        ...notApplicable(
          "The bulk route writes only draft records, never a firm record.",
        ),
        sourceFile: file,
      },
    ]);
    expect(recorded.status).toBe("success");
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "bulk route");
  }

  test("moving the file or renaming the symbol asks again, and the new place keeps the verdicts", () => {
    const workspace = baseWorkspace();
    reviewedAndCommitted(workspace);

    workspace.git("mv", "src/bulk.ts", "src/write-bulk.ts");
    workspace.write(".kb/symbols.yaml", manifest(true, "src/write-bulk.ts"));
    workspace.git("add", "-A");
    const [moved, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(String(moved?.message)).toContain("moved or was renamed");
    const states = (finding: Json | undefined) =>
      (finding?.evidence as { siblings: Json[] }).siblings.map(
        (entry) => entry.state,
      );
    expect(states(moved)).toEqual(["moved", "moved"]);

    const again = verdicts(workspace, [
      { ...holds(), sourceFile: "src/write-bulk.ts" },
      {
        ...notApplicable(
          "The bulk route writes only draft records, never a firm record.",
        ),
        sourceFile: "src/write-bulk.ts",
      },
    ]);
    expect(again.status).toBe("success");
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
    workspace.git("commit", "-q", "-m", "move bulk route");
    expect(
      workspace
        .git("ls-files", ".kb/sibling-reviews")
        .split("\n")
        .filter(Boolean),
    ).toHaveLength(2);

    workspace.write(
      "src/write-bulk.ts",
      BULK_SOURCE.replace("records.length", "records.filter(Boolean).length"),
    );
    workspace.git("add", "src/write-bulk.ts");
    expect(states(siblingFindings(workspace)[0])).toEqual([
      "code-changed",
      "code-changed",
    ]);
  }, 240_000);

  test("editing a sibling's statement asks for new verdicts before the commit", () => {
    const workspace = baseWorkspace();
    reviewedAndCommitted(workspace);

    // The restated claim describes, so no other check holds the commit.
    workspace.write(
      ".kb/requirements/REQ-write-evidence.md",
      requirement(
        workspace,
        "REQ-write-evidence",
        "Every write route records who asked for the write, as the handbook describes.",
      ),
    );
    workspace.git("add", "-A");
    const [stale, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(stale).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
    });
    expect(
      (stale?.evidence as { siblings: Json[] }).siblings.map(
        (entry) => `${entry.requirement}:${entry.state}`,
      ),
    ).toEqual(["REQ-write-evidence:statement-changed"]);

    const recorded = verdicts(workspace, [holds()]);
    expect(recorded.status).toBe("success");
    workspace.git("add", "-A");
    expect(siblingFindings(workspace)).toEqual([]);
  }, 240_000);
  test("recording a verdict deletes only the files the recorded symbol left behind", () => {
    const workspace = baseWorkspace();
    reviewedAndCommitted(workspace);

    workspace.git("mv", "src/bulk.ts", "src/write-bulk.ts");
    workspace.write(
      "src/batch.ts",
      "export function batchWrite(records: string[]): number {\n  return records.length;\n}\n",
    );
    workspace.write(
      ".kb/symbols.yaml",
      `${manifest(true, "src/write-bulk.ts")}${[
        "  - id: SYM-batch-write",
        "    title: batchWrite",
        "    sourceFile: src/batch.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-bulk-write",
        "      - type: covered_by",
        "        target: TEST-bulk-write",
        "",
      ].join("\n")}`,
    );
    workspace.git("add", "-A");
    const describe = (finding: Json) =>
      (finding.evidence as { symbol: string; siblings: Json[] }).siblings.map(
        (entry) =>
          `${(finding.evidence as { symbol: string }).symbol}:${entry.state}`,
      );
    const asked = siblingFindings(workspace).flatMap(describe).sort();
    expect(asked).toEqual([
      "batchWrite:missing",
      "batchWrite:missing",
      "bulkWrite:moved",
      "bulkWrite:moved",
    ]);

    const recorded = verdicts(workspace, [
      { ...holds(), sourceFile: "src/batch.ts", symbol: "batchWrite" },
      {
        ...notApplicable(
          "The batch route writes only draft records, never a firm record.",
        ),
        sourceFile: "src/batch.ts",
        symbol: "batchWrite",
      },
    ]);
    expect(recorded.status).toBe("success");
    expect(JSON.stringify(recorded)).not.toContain("Deleted");
    workspace.git("add", "-A");
    expect(
      workspace
        .git("ls-files", ".kb/sibling-reviews")
        .split("\n")
        .filter(Boolean),
    ).toHaveLength(4);
    expect(siblingFindings(workspace).flatMap(describe)).toEqual([
      "bulkWrite:moved",
      "bulkWrite:moved",
    ]);

    // Even with the old verdict files deleted in the same change, the moved
    // symbol is asked about: they are read from the base tree.
    const old = workspace
      .git("ls-tree", "-r", "--name-only", "HEAD", ".kb/sibling-reviews")
      .split("\n")
      .filter(Boolean);
    expect(old).toHaveLength(2);
    for (const file of old) workspace.git("rm", "-q", "-f", file);
    expect(
      siblingFindings(workspace)
        .flatMap(describe)
        .filter((entry) => entry.startsWith("bulkWrite")),
    ).toEqual(["bulkWrite:moved", "bulkWrite:moved"]);
  }, 300_000);

  const NOT_FIRM =
    "The bulk route writes only draft records, never a firm record.";
  const reviewFiles = (workspace: ConsumerWorkspace) =>
    workspace
      .git("ls-files", ".kb/sibling-reviews")
      .split("\n")
      .filter(Boolean);
  const bulkEntry = (id: string, title: string, file: string) =>
    [
      `  - id: ${id}`,
      `    title: ${title}`,
      `    sourceFile: ${file}`,
      "    relationships:",
      "      - type: implements",
      "        target: REQ-bulk-write",
      "      - type: covered_by",
      "        target: TEST-bulk-write",
      "",
    ].join("\n");
  const fn = (name: string) =>
    `export function ${name}(records: string[]): number {\n  return records.length;\n}\n`;
  const pair = (file: string, symbol: string): Json[] => [
    { ...holds(), sourceFile: file, symbol },
    { ...notApplicable(NOT_FIRM), sourceFile: file, symbol },
  ];

  test("recording a renamed symbol removes the files filed under its old name", () => {
    const workspace = baseWorkspace();
    reviewedAndCommitted(workspace);
    const before = reviewFiles(workspace);
    expect(before.every((file) => file.includes("bulkWrite"))).toBe(true);

    workspace.write("src/bulk.ts", fn("bulkWriteAll"));
    workspace.write(
      ".kb/symbols.yaml",
      manifest(false) +
        bulkEntry("SYM-bulk-write", "bulkWriteAll", "src/bulk.ts"),
    );
    workspace.git("add", "-A");
    const recorded = verdicts(workspace, pair("src/bulk.ts", "bulkWriteAll"));
    expect(recorded.status).toBe("success");
    expect(JSON.stringify(recorded)).toContain("deletedVerdictFiles");
    workspace.git("add", "-A");
    const after = reviewFiles(workspace);
    expect(after).toHaveLength(2);
    expect(after.every((file) => file.includes("bulkWriteAll"))).toBe(true);
    expect(siblingFindings(workspace)).toEqual([]);
  }, 300_000);

  test("recording one of two same-named symbols that both moved leaves the other's files", () => {
    const workspace = baseWorkspace();
    workspace.write("src/a.ts", fn("bulkWrite"));
    workspace.write("src/b.ts", fn("bulkWrite"));
    workspace.write(
      ".kb/requirements/REQ-bulk-write.md",
      requirement(workspace, "REQ-bulk-write", BULK),
    );
    workspace.write(
      ".kb/symbols.yaml",
      manifest(false) +
        bulkEntry("SYM-bulk-write-a", "bulkWrite", "src/a.ts") +
        bulkEntry("SYM-bulk-write-b", "bulkWrite", "src/b.ts"),
    );
    workspace.git("add", "-A");
    expect(
      verdicts(workspace, [
        ...pair("src/a.ts", "bulkWrite"),
        ...pair("src/b.ts", "bulkWrite"),
      ]).status,
    ).toBe("success");
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "two bulk routes");

    workspace.git("mv", "src/a.ts", "src/a2.ts");
    workspace.git("mv", "src/b.ts", "src/b2.ts");
    workspace.write(
      ".kb/symbols.yaml",
      manifest(false) +
        bulkEntry("SYM-bulk-write-a", "bulkWrite", "src/a2.ts") +
        bulkEntry("SYM-bulk-write-b", "bulkWrite", "src/b2.ts"),
    );
    workspace.git("add", "-A");
    const recorded = verdicts(workspace, pair("src/a2.ts", "bulkWrite"));
    expect(recorded.status).toBe("success");
    workspace.git("add", "-A");
    const files = reviewFiles(workspace);
    // Two new files for a2, the old two for b stay, a's old two are gone.
    expect(files).toHaveLength(4);
    const asked = siblingFindings(workspace).flatMap((finding) =>
      (finding.evidence as { siblings: Json[] }).siblings.map(
        (entry) =>
          `${(finding.evidence as { symbol: string }).symbol}:${entry.state}`,
      ),
    );
    // Only the symbol that was not recorded is still asked about.
    expect(asked).toEqual(["bulkWrite:moved", "bulkWrite:moved"]);
  }, 300_000);

  test("a merge that combines a restated sibling with a verdict recorded for the old statement asks again", () => {
    const workspace = baseWorkspace();
    const main = workspace.git("branch", "--show-current").trim();
    workspace.git("checkout", "-q", "-b", "feature");
    reviewedAndCommitted(workspace);
    workspace.git("checkout", "-q", main);
    workspace.write(
      ".kb/requirements/REQ-write-evidence.md",
      requirement(
        workspace,
        "REQ-write-evidence",
        "Every write route records who asked for the write, as the handbook describes.",
      ),
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "restate the sibling");

    // Merging the feature into main, and main into the feature, both combine
    // the restated statement with the verdicts recorded for the old one.
    workspace.git("merge", "-q", "--no-commit", "--no-ff", "feature");
    const [stale, ...more] = siblingFindings(workspace);
    expect(more).toEqual([]);
    expect(
      (stale?.evidence as { siblings: Json[] }).siblings.map(
        (entry) => `${entry.requirement}:${entry.state}`,
      ),
    ).toEqual(["REQ-write-evidence:statement-changed"]);
    workspace.git("merge", "--abort");

    workspace.git("checkout", "-q", "feature");
    workspace.git("merge", "-q", "--no-commit", "--no-ff", main);
    expect(siblingFindings(workspace)).toHaveLength(1);
  }, 300_000);
});
