import assert from "node:assert";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  kibi,
  packAll,
  stageSourceFile,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: an ADR is graded from its scenarios' receipts and claim certificates.
 *
 * SCEN-kibi-adr-evidence-ladder — five architecture decisions are authored as
 * Markdown with the invariant proof recipes of docs/proving-requirements.md:
 * a dependency boundary (source proof), a conformance matrix, a crash point
 * list with a source proof of the calls it covers, and a finite metamorphic
 * domain (exhaustive proofs). `kibi sync` keeps
 * their fields and links, `kibi upsert` accepts the same fields, and after
 * `kibi prove` the engine's adr_proof_status reports each proved, while an
 * ADR backed by a sampled property test stays tested, an ADR with links and
 * no receipt earns nothing, and a new forbidden import drops the boundary
 * ADR below its proved floor.
 */

type Claim = Readonly<{
  adr: string;
  statement: string;
  property: string;
  operator: "eq" | "subset_of";
  members: readonly string[];
  test: string;
  /** The executable symbol of the file that proves the claim. */
  proof: string;
  contract: string;
}>;

type Analysis = Readonly<{
  claimKey: string;
  claimText: string;
  role: string;
  end: number;
  sourceHash: string;
}>;

const CELLS = [
  "sqlite:insert",
  "sqlite:delete",
  "memory:insert",
  "memory:delete",
];
const CRASH_POINTS = ["before_write", "after_write", "after_rename"];
const EDIT_CASES = ["add:req", "add:adr", "remove:req", "remove:adr"];

const CLAIMS: readonly Claim[] = [
  {
    adr: "ADR-layer-boundary",
    statement:
      "The domain layer must import only the ids module and node:path.",
    property: "domain_imports",
    operator: "subset_of",
    // Kibi lists a Node built-in under both of its spellings.
    members: ["./ids.mjs", "node:path", "path"],
    test: "TEST-adr-layer-boundary",
    proof: "SYM-PROOF",
    contract:
      "  kind: source\n  source:\n    reader: references\n    files: domain/**\n    extract: imports\n",
  },
  {
    adr: "ADR-adapter-conformance",
    statement: "Every adapter must pass every storage case.",
    property: "adapter_cells",
    operator: "eq",
    members: CELLS,
    test: "TEST-adr-adapter-conformance",
    proof: "SYM-PROOF-CELLS",
    contract:
      "  kind: exhaustive\n  domain_source:\n    symbol_id: SYM-CELLS\n",
  },
  {
    adr: "ADR-crash-recovery",
    statement: "A commit must recover from a crash at every crash point.",
    property: "crash_points",
    operator: "eq",
    members: CRASH_POINTS,
    test: "TEST-adr-crash-recovery",
    proof: "SYM-PROOF-CRASH",
    contract:
      "  kind: exhaustive\n  domain_source:\n    symbol_id: SYM-CRASH-POINTS\n",
  },
  {
    adr: "ADR-commit-steps",
    statement:
      "The commit module must call only the steps the crash list covers.",
    property: "commit_calls",
    operator: "subset_of",
    // Kibi lists an imported function under its own and its module's name.
    members: [
      "fs.renameSync",
      "fs.writeFileSync",
      "reach",
      "renameSync",
      "writeFileSync",
    ],
    test: "TEST-adr-commit-steps",
    proof: "SYM-PROOF",
    contract:
      "  kind: source\n  source:\n    reader: references\n    files: store/commit.mjs\n    extract: calls\n",
  },
  {
    adr: "ADR-edit-equivalence",
    statement: "Every edit case must match a full rebuild.",
    property: "edit_cases",
    operator: "eq",
    members: EDIT_CASES,
    test: "TEST-adr-edit-equivalence",
    proof: "SYM-PROOF-EDITS",
    contract:
      "  kind: exhaustive\n  domain_source:\n    symbol_id: SYM-EDIT-CASES\n",
  },
];

const exhaustive = (
  testId: string,
  symbol: string,
  name: string,
  file: string,
) =>
  `import { ${name} } from "../${file}";
import { emit } from "./emit.mjs";
emit("${testId}", {
  kind: "exhaustive",
  domain: { symbol_id: "${symbol}", members: ${name} },
  results: ${name}.map((member) => ({ member, outcome: "passed" })),
});
`;

const SOURCES: Record<string, string> = {
  "domain/ids.mjs": "export const id = (name) => name.toLowerCase();\n",
  "domain/model.mjs": `import path from "node:path";
import { id } from "./ids.mjs";
export const file = (name) => path.join("models", id(name));
`,
  "cells.mjs": `export const ADAPTERS = ["sqlite", "memory"];
export const CASES = ["insert", "delete"];
export const CELLS = ADAPTERS.flatMap((a) => CASES.map((c) => \`\${a}:\${c}\`));
`,
  "crash.mjs": `export const CRASH_POINTS = ${JSON.stringify(CRASH_POINTS)};
`,
  "store/commit.mjs": `import { renameSync, writeFileSync } from "node:fs";

export function commit(file, value, reach) {
  reach("before_write");
  writeFileSync(\`\${file}.tmp\`, value);
  reach("after_write");
  renameSync(\`\${file}.tmp\`, file);
  reach("after_rename");
}
`,
  "edits.mjs": `export const EDIT_CASES = ["add", "remove"].flatMap((edit) =>
  ["req", "adr"].map((type) => \`\${edit}:\${type}\`),
);
`,
  "proofs/cells-proof.mjs": exhaustive(
    "TEST-adr-adapter-conformance",
    "SYM-CELLS",
    "CELLS",
    "cells.mjs",
  ),
  // Crashes at each point, then checks the file holds one whole value.
  "proofs/crash-proof.mjs": `import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CRASH_POINTS } from "../crash.mjs";
import { commit } from "../store/commit.mjs";
import { emit } from "./emit.mjs";
const survives = (point) => {
  const file = join(mkdtempSync(join(tmpdir(), "commit-")), "data");
  writeFileSync(file, "old");
  try {
    commit(file, "new", (reached) => {
      if (reached === point) throw new Error("crash");
    });
    return false;
  } catch {
    return ["old", "new"].includes(readFileSync(file, "utf8"));
  }
};
emit("TEST-adr-crash-recovery", {
  kind: "exhaustive",
  domain: { symbol_id: "SYM-CRASH-POINTS", members: CRASH_POINTS },
  results: CRASH_POINTS.map((member) => ({
    member,
    outcome: survives(member) ? "passed" : "failed",
  })),
});
`,
  "proofs/edits-proof.mjs": exhaustive(
    "TEST-adr-edit-equivalence",
    "SYM-EDIT-CASES",
    "EDIT_CASES",
    "edits.mjs",
  ),
  "proofs/emit.mjs": `import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const selected = new Set(JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]"));
export function emit(testId, fields) {
  const directory = process.env.KIBI_PROOF_CERTIFICATES;
  if (!directory || !selected.has(testId)) return;
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, testId + ".json"), JSON.stringify({ version: "kibi.code-certificate.v1", test_id: testId, ...fields }));
}
`,
  "run-proofs.mjs": `await import("./proofs/cells-proof.mjs");
await import("./proofs/crash-proof.mjs");
await import("./proofs/edits-proof.mjs");
`,
};

const SYMBOLS: readonly Readonly<{
  id: string;
  title: string;
  sourceFile: string;
  links: readonly (readonly [string, string])[];
}>[] = [
  {
    id: "SYM-CELLS",
    title: "CELLS",
    sourceFile: "cells.mjs",
    links: [
      ["constrained_by", "ADR-adapter-conformance"],
      ["covered_by", "TEST-adr-adapter-conformance"],
    ],
  },
  {
    id: "SYM-CRASH-POINTS",
    title: "CRASH_POINTS",
    sourceFile: "crash.mjs",
    links: [
      ["constrained_by", "ADR-crash-recovery"],
      ["covered_by", "TEST-adr-crash-recovery"],
    ],
  },
  {
    id: "SYM-EDIT-CASES",
    title: "EDIT_CASES",
    sourceFile: "edits.mjs",
    links: [
      ["constrained_by", "ADR-edit-equivalence"],
      ["covered_by", "TEST-adr-edit-equivalence"],
    ],
  },
  ...(
    [
      ["SYM-PROOF-CELLS", "proofs/cells-proof.mjs", "adapter-conformance"],
      ["SYM-PROOF-CRASH", "proofs/crash-proof.mjs", "crash-recovery"],
      ["SYM-PROOF-EDITS", "proofs/edits-proof.mjs", "edit-equivalence"],
    ] as const
  ).map(([id, sourceFile, name]) => ({
    id,
    title: `${name} proof`,
    sourceFile,
    links: [["executable_for", `TEST-adr-${name}`] as const],
  })),
  {
    id: "SYM-PROOF",
    title: "invariant proofs",
    sourceFile: "run-proofs.mjs",
    links: [
      ["executable_for", "TEST-adr-scenarios"],
      ["executable_for", "TEST-adr-layer-boundary"],
      ["executable_for", "TEST-adr-commit-steps"],
      ["executable_for", "TEST-adr-sampled"],
    ],
  },
];

function write(sandbox: TestSandbox, relative: string, text: string): void {
  const file = join(sandbox.repoDir, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  stageSourceFile(sandbox, relative);
}

async function json(
  sandbox: TestSandbox,
  args: string[],
  input: unknown,
): Promise<Record<string, unknown>> {
  const request = join(sandbox.repoDir, ".request.json");
  writeFileSync(request, JSON.stringify(input));
  const result = await kibi(sandbox, [...args, "--input", request]);
  assert.strictEqual(result.exitCode, 0, result.stdout + result.stderr);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

async function ok(sandbox: TestSandbox, args: string[]): Promise<void> {
  const result = await kibi(sandbox, args, { timeoutMs: 240000 });
  assert.strictEqual(result.exitCode, 0, result.stdout + result.stderr);
}

/** The claim key and source hash kibi model gives a one-sentence statement. */
async function analyze(
  sandbox: TestSandbox,
  adr: string,
  statement: string,
): Promise<Analysis> {
  const result = await json(sandbox, ["model"], {
    mode: "analyze",
    id: adr,
    text: statement,
  });
  const receipt = (result.data as { receipt: Record<string, unknown> }).receipt;
  const [proposition] = receipt.propositions as {
    claim_key: string;
    claim_text: string;
    role: string;
    span: { end: number };
  }[];
  assert.ok(proposition, `no claim in ${statement}`);
  return {
    claimKey: proposition.claim_key,
    claimText: proposition.claim_text,
    role: proposition.role,
    end: proposition.span.end,
    sourceHash: (receipt.inventory_contract as { source_hash: string })
      .source_hash,
  };
}

function adrDocument(
  id: string,
  statement: string,
  claim: Analysis,
  links: readonly (readonly [string, string])[],
): string {
  return `---
id: ${id}
title: ${statement}
type: adr
status: accepted
firmness: firm
required_evidence: proved
semantic_text: ${JSON.stringify(statement)}
logic_claims:
  - ${claim.claimKey}
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ${claim.sourceHash}
semantic_inventory:
  - claim_key: ${claim.claimKey}
    claim_text: ${JSON.stringify(claim.claimText)}
    role: ${claim.role}
    status: modeled
    span:
      start: 0
      end: ${claim.end}
links:
${links.map(([type, target]) => `  - type: ${type}\n    target: ${target}`).join("\n")}
---

${statement}
`;
}

function testDocument(
  id: string,
  scope: string,
  contract: string,
  proof = "SYM-PROOF",
): string {
  return `---
id: ${id}
title: ${id}
type: test
status: passing
source: .kb/tests/${id}.md
verification_scope: ${scope}
proof_contract:
  version: kibi.proof-contract.v1
  integration: command
  required_proofs:
    - symbol_id: ${proof}
      target: default
  success_policy: all_required_first_attempt
${contract}---

A proof of one architecture invariant.
`;
}

async function provision(sandbox: TestSandbox): Promise<void> {
  for (const [file, content] of Object.entries(SOURCES))
    write(sandbox, file, content);
  write(
    sandbox,
    ".kb/proof/integrations.json",
    JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "command",
          producer: "command",
          command: ["node", "run-proofs.mjs"],
          artifact: ".kb/proof/runs/command.json",
          targets: ["default"],
          description: "Runs the invariant proofs.",
        },
      ],
    }),
  );
  const specified: (readonly [string, string])[] = [];
  for (const claim of CLAIMS) {
    const analysis = await analyze(sandbox, claim.adr, claim.statement);
    const name = claim.adr.slice("ADR-".length);
    const scenario = `SCEN-adr-${name}`;
    specified.push(["verified_by", scenario]);
    write(
      sandbox,
      `.kb/facts/FACT-adr-${name}-subject.md`,
      `---\nid: FACT-adr-${name}-subject\ntitle: ${name}\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: sandbox.${claim.property}\n---\n\nThe subject.\n`,
    );
    write(
      sandbox,
      `.kb/facts/FACT-adr-${name}.md`,
      `---\nid: FACT-adr-${name}\ntitle: ${name} set\ntype: fact\nstatus: active\nfact_kind: property_value\nsubject_key: sandbox.${claim.property}\nproperty_key: ${claim.property}\nvalue_type: set\noperator: ${claim.operator}\nvalue_set: ${JSON.stringify(claim.members)}\nclaim_key: ${analysis.claimKey}\nclaim_text: ${JSON.stringify(analysis.claimText)}\n---\n\nThe members.\n`,
    );
    write(
      sandbox,
      `.kb/scenarios/${scenario}.md`,
      `---\nid: ${scenario}\ntitle: ${name} holds\ntype: scenario\nstatus: active\n---\n\nThe invariant holds.\n`,
    );
    write(
      sandbox,
      `.kb/tests/${claim.test}.md`,
      testDocument(
        claim.test,
        "unit",
        `${claim.contract}  proves:\n    - ${analysis.claimKey}\n`,
        claim.proof,
      ),
    );
    write(
      sandbox,
      `.kb/adr/${claim.adr}.md`,
      adrDocument(claim.adr, claim.statement, analysis, [
        ["specified_by", scenario],
        ["constrains", `FACT-adr-${name}-subject`],
        ["requires_property", `FACT-adr-${name}`],
      ]),
    );
  }
  // One end-to-end test runs every scenario; the certificate tests below prove.
  write(
    sandbox,
    ".kb/tests/TEST-adr-scenarios.md",
    testDocument("TEST-adr-scenarios", "end_to_end", ""),
  );
  write(
    sandbox,
    ".kb/tests/TEST-adr-sampled.md",
    testDocument("TEST-adr-sampled", "end_to_end", "  kind: property\n"),
  );
  write(
    sandbox,
    ".kb/scenarios/SCEN-adr-sampled.md",
    "---\nid: SCEN-adr-sampled\ntitle: Random edits\ntype: scenario\nstatus: active\n---\n\nRandom edits match a rebuild.\n",
  );
  write(
    sandbox,
    ".kb/scenarios/SCEN-adr-links-only.md",
    "---\nid: SCEN-adr-links-only\ntitle: Never run\ntype: scenario\nstatus: active\n---\n\nNothing runs this.\n",
  );
  write(
    sandbox,
    ".kb/tests/TEST-adr-never-run.md",
    "---\nid: TEST-adr-never-run\ntitle: Never run\ntype: test\nstatus: pending\nverification_scope: end_to_end\n---\n\nNo contract.\n",
  );
  await ok(sandbox, ["sync"]);

  // The same fields and links through kibi upsert, on ADRs the CLI writes.
  for (const [id, scenario, test] of [
    ["ADR-sampled-equivalence", "SCEN-adr-sampled", "TEST-adr-sampled"],
    ["ADR-links-only", "SCEN-adr-links-only", "TEST-adr-never-run"],
  ] as const) {
    await json(sandbox, ["upsert"], {
      type: "adr",
      id,
      properties: {
        title: id,
        status: "accepted",
        firmness: "default",
        required_evidence: id === "ADR-links-only" ? "tested" : "proved",
        semantic_text: "Random edits must match a full rebuild.",
      },
      relationships: [{ type: "specified_by", from: id, to: scenario }],
      document: { body: "A decision recorded through upsert." },
    });
    await json(sandbox, ["upsert"], {
      type: "scenario",
      id: scenario,
      properties: { title: scenario, status: "active" },
      relationships: [{ type: "verified_by", from: scenario, to: test }],
    });
  }
  await json(sandbox, ["upsert"], {
    type: "adr",
    id: "ADR-rationale-only",
    properties: {
      title: "Why the store is append only",
      status: "accepted",
      proof_exempt: true,
      proof_exempt_reason: "Historical context, states no invariant",
    },
    document: { body: "Context only." },
  });
  // The claim tests and the end-to-end test verify each claim's scenario.
  for (const claim of CLAIMS) {
    const scenario = `SCEN-adr-${claim.adr.slice("ADR-".length)}`;
    await json(sandbox, ["upsert"], {
      type: "scenario",
      id: scenario,
      properties: { title: `${scenario} holds`, status: "active" },
      relationships: [
        { type: "verified_by", from: scenario, to: claim.test },
        { type: "verified_by", from: scenario, to: "TEST-adr-scenarios" },
      ],
    });
  }
  for (const symbol of SYMBOLS) {
    await json(sandbox, ["upsert"], {
      type: "symbol",
      id: symbol.id,
      properties: {
        title: symbol.title,
        status: "active",
        sourceFile: symbol.sourceFile,
        symbol_role: "behavioral",
      },
      relationships: symbol.links.map(([type, to]) => ({
        type,
        from: symbol.id,
        to,
      })),
    });
  }
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
}

type AdrStatus = Readonly<{
  proofStatus: string;
  evidenceLevel: string;
  requiredEvidence: string;
  exemptReason: string;
  gaps: readonly string[];
  claimBindingRejections: readonly unknown[];
  certificateRejections: readonly unknown[];
}>;

/** adr_proof_status over the installed engine, against the proved snapshot. */
async function adrStatuses(
  sandbox: TestSandbox,
  ids: readonly string[],
): Promise<Record<string, AdrStatus>> {
  const receipt = readFileSync(
    join(sandbox.repoDir, ".kb/tests/TEST-adr-scenarios.md"),
    "utf8",
  );
  const snapshot = [...receipt.matchAll(/code_snapshot: ([0-9a-f]{64})/g)].at(
    -1,
  )?.[1];
  assert.ok(snapshot, receipt);
  const require = createRequire(sandbox.kibiBin);
  const { PrologProcess } = (await import(
    pathToFileURL(require.resolve("@getkibi/cli/prolog")).href
  )) as {
    PrologProcess: new () => {
      start(): Promise<void>;
      terminate(): Promise<void>;
      query(goal: string): Promise<{ success: boolean; error?: string }>;
      rpc(method: string, params: object): Promise<unknown>;
    };
  };
  // The engine that kibi started holds the branch store; release it first.
  await ok(sandbox, ["engine", "stop"]);
  const prolog = new PrologProcess();
  await prolog.start();
  try {
    // The branch store is the one directory under .kb/branches with a manifest.
    const branches = join(sandbox.repoDir, ".kb", "branches");
    const stores = readdirSync(branches)
      .map((name) => join(branches, name))
      .filter((dir) => existsSync(join(dir, "branch.json")));
    assert.strictEqual(stores.length, 1, stores.join(", "));
    const branch = stores[0];
    const attached = await prolog.query(`kb_attach('${branch}')`);
    assert.ok(attached.success, attached.error);
    const statuses: Record<string, AdrStatus> = {};
    for (const adrId of ids) {
      const response = (await prolog.rpc("adr_proof_status", {
        adrId,
        verificationSnapshot: snapshot,
        checkedAt: new Date().toISOString(),
      })) as { ok: boolean; result: AdrStatus };
      assert.ok(response.ok, JSON.stringify(response));
      statuses[adrId] = response.result;
    }
    return statuses;
  } finally {
    await prolog.terminate();
  }
}

/** Provisions the recipes and checks what each ADR earns. */
export async function checkAdrEvidenceLadder(
  sandbox: TestSandbox,
): Promise<void> {
  await provision(sandbox);
  await ok(sandbox, ["prove", "--all"]);
  const proved = CLAIMS.map((claim) => claim.adr);
  const statuses = await adrStatuses(sandbox, [
    ...proved,
    "ADR-sampled-equivalence",
    "ADR-links-only",
    "ADR-rationale-only",
  ]);
  for (const id of proved) {
    const status = statuses[id] as AdrStatus;
    assert.strictEqual(
      status.evidenceLevel,
      "proved",
      `${id}: ${JSON.stringify(status)}`,
    );
    assert.strictEqual(status.proofStatus, "satisfied", id);
  }
  const sampled = statuses["ADR-sampled-equivalence"] as AdrStatus;
  assert.strictEqual(sampled.evidenceLevel, "tested", JSON.stringify(sampled));
  assert.strictEqual(sampled.proofStatus, "incomplete");
  const linked = statuses["ADR-links-only"] as AdrStatus;
  assert.strictEqual(linked.proofStatus, "incomplete");
  assert.notStrictEqual(linked.evidenceLevel, "tested", JSON.stringify(linked));
  assert.notStrictEqual(linked.evidenceLevel, "proved");
  const exempt = statuses["ADR-rationale-only"] as AdrStatus;
  assert.strictEqual(exempt.proofStatus, "exempt", JSON.stringify(exempt));

  // A forbidden import into the domain layer: the source proof no longer holds.
  write(
    sandbox,
    "domain/model.mjs",
    `import { CELLS } from "../cells.mjs";\n${SOURCES["domain/model.mjs"]}`,
  );
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const after = (await adrStatuses(sandbox, ["ADR-layer-boundary"]))[
    "ADR-layer-boundary"
  ] as AdrStatus;
  assert.notStrictEqual(after.evidenceLevel, "proved", JSON.stringify(after));
  assert.strictEqual(after.proofStatus, "incomplete");
}

if (RUN_NODE_TEST_SUITE) {
  describe("E2E: ADR evidence ladder", () => {
    let tarballs: Tarballs;
    let sandbox: TestSandbox;
    let hasProlog = false;

    before(
      async () => {
        hasProlog = checkPrologAvailable();
        tarballs = await packAll();
        sandbox = createSandbox();
        await sandbox.install(tarballs);
        await sandbox.initGitRepo();
        await kibi(sandbox, ["init", "--no-hooks"]);
      },
      { timeout: 240000 },
    );

    after(
      async () => {
        if (sandbox) await sandbox.cleanup();
      },
      { timeout: 120000 },
    );

    it(
      "grades an ADR from receipts and certificates, never from links",
      { timeout: 600000 },
      async (testContext) => {
        if (!hasProlog) {
          testContext.skip("SWI-Prolog is unavailable");
          return;
        }
        await checkAdrEvidenceLadder(sandbox);
      },
    );
  });
}
