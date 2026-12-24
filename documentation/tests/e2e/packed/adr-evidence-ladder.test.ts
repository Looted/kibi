import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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
  unprovedClaims: readonly string[];
  claimBindingRejections: readonly unknown[];
  certificateRejections: readonly unknown[];
}>;

/** adr_proof_status over the installed engine, against the proved snapshot. */
async function adrStatuses(
  sandbox: TestSandbox,
  ids: readonly string[],
  provedTest = "TEST-adr-scenarios",
): Promise<Record<string, AdrStatus>> {
  const receipt = readFileSync(
    join(sandbox.repoDir, `.kb/tests/${provedTest}.md`),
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

type Boundary =
  | "every-scenario"
  | "every-claim"
  | "default-floor"
  | "kept-fields"
  | "held-ledger"
  | "kept-links"
  | "refused-fields";

/** A receipt-producing command and one end-to-end test that it runs. */
async function provisionRunner(sandbox: TestSandbox): Promise<void> {
  write(sandbox, "run-proofs.mjs", SOURCES["run-proofs.mjs"] as string);
  for (const file of Object.keys(SOURCES))
    if (file !== "run-proofs.mjs")
      write(sandbox, file, SOURCES[file] as string);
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
  write(
    sandbox,
    ".kb/tests/TEST-adr-run.md",
    testDocument("TEST-adr-run", "end_to_end", ""),
  );
  write(
    sandbox,
    ".kb/tests/TEST-adr-never-run.md",
    "---\nid: TEST-adr-never-run\ntitle: Never run\ntype: test\nstatus: pending\nverification_scope: end_to_end\n---\n\nNo contract.\n",
  );
}

async function proofSymbol(
  sandbox: TestSandbox,
  tests: readonly string[],
): Promise<void> {
  await json(sandbox, ["upsert"], {
    type: "symbol",
    id: "SYM-PROOF",
    properties: {
      title: "invariant proofs",
      status: "active",
      sourceFile: "run-proofs.mjs",
      symbol_role: "behavioral",
    },
    relationships: tests.map((to) => ({
      type: "executable_for",
      from: "SYM-PROOF",
      to,
    })),
  });
}

function scenarioDocument(
  sandbox: TestSandbox,
  id: string,
  tests: readonly string[],
): void {
  write(
    sandbox,
    `.kb/scenarios/${id}.md`,
    `---\nid: ${id}\ntitle: ${id}\ntype: scenario\nstatus: active\nlinks:\n${tests.map((test) => `  - type: verified_by\n    target: ${test}`).join("\n")}\n---\n\nThe invariant holds.\n`,
  );
}

/** An ADR that states no required_evidence; `extra` is its front matter. */
function plainAdr(
  sandbox: TestSandbox,
  id: string,
  extra: string,
  scenarios: readonly string[],
): void {
  write(
    sandbox,
    `.kb/adr/${id}.md`,
    `---\nid: ${id}\ntitle: ${id}\ntype: adr\nstatus: accepted\n${extra}links:\n${scenarios.map((s) => `  - type: specified_by\n    target: ${s}`).join("\n")}\n---\n\nA decision.\n`,
  );
}

/** One scenario without a receipt keeps the ADR from reading tested. */
async function checkEveryScenario(sandbox: TestSandbox): Promise<void> {
  await provisionRunner(sandbox);
  scenarioDocument(sandbox, "SCEN-adr-ran", ["TEST-adr-run"]);
  scenarioDocument(sandbox, "SCEN-adr-unrun", ["TEST-adr-never-run"]);
  plainAdr(sandbox, "ADR-one-scenario", "firmness: firm\n", ["SCEN-adr-ran"]);
  plainAdr(sandbox, "ADR-two-scenarios", "firmness: firm\n", [
    "SCEN-adr-ran",
    "SCEN-adr-unrun",
  ]);
  await ok(sandbox, ["sync"]);
  await proofSymbol(sandbox, ["TEST-adr-run"]);
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const statuses = await adrStatuses(
    sandbox,
    ["ADR-one-scenario", "ADR-two-scenarios"],
    "TEST-adr-run",
  );
  const one = statuses["ADR-one-scenario"] as AdrStatus;
  assert.strictEqual(one.evidenceLevel, "tested", JSON.stringify(one));
  assert.strictEqual(one.proofStatus, "satisfied");
  const two = statuses["ADR-two-scenarios"] as AdrStatus;
  assert.notStrictEqual(two.evidenceLevel, "tested", JSON.stringify(two));
  assert.notStrictEqual(two.evidenceLevel, "proved", JSON.stringify(two));
  assert.strictEqual(two.proofStatus, "incomplete", JSON.stringify(two));
}

/**
 * Proved needs both halves: a certificate for every claim, and the tested
 * level underneath it.
 */
async function checkEveryClaim(sandbox: TestSandbox): Promise<void> {
  await provisionRunner(sandbox);
  const boundary = CLAIMS[0] as Claim;
  const unproved = CLAIMS[4] as Claim;
  const certified: string[] = [];
  const subject = (name: string, property: string) =>
    write(
      sandbox,
      `.kb/facts/FACT-adr-${name}-subject.md`,
      `---\nid: FACT-adr-${name}-subject\ntitle: ${name}\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: sandbox.${property}\n---\n\nThe subject.\n`,
    );
  const fact = (name: string, claim: Claim, analysis: Analysis) =>
    write(
      sandbox,
      `.kb/facts/FACT-adr-${name}.md`,
      `---\nid: FACT-adr-${name}\ntitle: ${name} set\ntype: fact\nstatus: active\nfact_kind: property_value\nsubject_key: sandbox.${claim.property}\nproperty_key: ${claim.property}\nvalue_type: set\noperator: ${claim.operator}\nvalue_set: ${JSON.stringify(claim.members)}\nclaim_key: ${analysis.claimKey}\nclaim_text: ${JSON.stringify(analysis.claimText)}\n---\n\nThe members.\n`,
    );
  subject("boundary", boundary.property);
  subject("edits", unproved.property);
  // Each ADR states the dependency boundary; one also states a second rule
  // that no certificate test proves.
  for (const [id, scenario, tests] of [
    ["ADR-certified", "SCEN-adr-certified", ["TEST-adr-run"]],
    ["ADR-half-certified", "SCEN-adr-half", ["TEST-adr-run"]],
    ["ADR-certified-unrun", "SCEN-adr-untested", ["TEST-adr-never-run"]],
  ] as const) {
    const first = await analyze(sandbox, id, boundary.statement);
    certified.push(first.claimKey);
    fact(`${id}-boundary`, boundary, first);
    scenarioDocument(sandbox, scenario, [...tests, "TEST-adr-certificate"]);
    let document = adrDocument(id, boundary.statement, first, [
      ["specified_by", scenario],
      ["constrains", "FACT-adr-boundary-subject"],
      ["requires_property", `FACT-adr-${id}-boundary`],
    ]);
    if (id === "ADR-half-certified") {
      const statement = `${boundary.statement} ${unproved.statement}`;
      const receipt = (
        (await json(sandbox, ["model"], {
          mode: "analyze",
          id,
          text: statement,
        })) as { data: { receipt: Record<string, unknown> } }
      ).data.receipt;
      const claims = receipt.propositions as {
        claim_key: string;
        claim_text: string;
        role: string;
        span: { start: number; end: number };
      }[];
      assert.strictEqual(claims.length, 2, JSON.stringify(claims));
      const [a, b] = claims as [(typeof claims)[0], (typeof claims)[0]];
      certified[certified.length - 1] = a.claim_key;
      const sourceHash = (receipt.inventory_contract as { source_hash: string })
        .source_hash;
      fact(`${id}-boundary`, boundary, {
        ...first,
        claimKey: a.claim_key,
        claimText: a.claim_text,
      });
      fact(`${id}-edits`, unproved, {
        ...first,
        claimKey: b.claim_key,
        claimText: b.claim_text,
      });
      const ledger = claims
        .map(
          (c) =>
            `  - claim_key: ${c.claim_key}\n    claim_text: ${JSON.stringify(c.claim_text)}\n    role: ${c.role}\n    status: modeled\n    span:\n      start: ${c.span.start}\n      end: ${c.span.end}\n`,
        )
        .join("");
      document = `---
id: ${id}
title: ${statement}
type: adr
status: accepted
firmness: firm
required_evidence: proved
semantic_text: ${JSON.stringify(statement)}
logic_claims:
  - ${a.claim_key}
  - ${b.claim_key}
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ${sourceHash}
semantic_inventory:
${ledger}links:
  - type: specified_by
    target: ${scenario}
  - type: constrains
    target: FACT-adr-boundary-subject
  - type: constrains
    target: FACT-adr-edits-subject
  - type: requires_property
    target: FACT-adr-${id}-boundary
  - type: requires_property
    target: FACT-adr-${id}-edits
---

${statement}
`;
    }
    write(sandbox, `.kb/adr/${id}.md`, document);
  }
  write(
    sandbox,
    ".kb/tests/TEST-adr-certificate.md",
    testDocument(
      "TEST-adr-certificate",
      "unit",
      `${boundary.contract}  proves:\n${[...new Set(certified)].map((key) => `    - ${key}`).join("\n")}\n`,
    ),
  );
  await ok(sandbox, ["sync"]);
  await proofSymbol(sandbox, ["TEST-adr-run", "TEST-adr-certificate"]);
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const statuses = await adrStatuses(
    sandbox,
    ["ADR-certified", "ADR-half-certified", "ADR-certified-unrun"],
    "TEST-adr-run",
  );
  const full = statuses["ADR-certified"] as AdrStatus;
  assert.strictEqual(full.evidenceLevel, "proved", JSON.stringify(full));
  const half = statuses["ADR-half-certified"] as AdrStatus;
  assert.strictEqual(half.evidenceLevel, "tested", JSON.stringify(half));
  assert.strictEqual(half.proofStatus, "incomplete");
  assert.strictEqual(half.unprovedClaims.length, 1, JSON.stringify(half));
  const unrun = statuses["ADR-certified-unrun"] as AdrStatus;
  assert.notStrictEqual(unrun.evidenceLevel, "proved", JSON.stringify(unrun));
  assert.notStrictEqual(unrun.evidenceLevel, "tested", JSON.stringify(unrun));
  assert.strictEqual(unrun.proofStatus, "incomplete");
}

/** Without required_evidence the floor follows firmness, and nothing else. */
async function checkDefaultFloor(sandbox: TestSandbox): Promise<void> {
  await provisionRunner(sandbox);
  scenarioDocument(sandbox, "SCEN-adr-ran", ["TEST-adr-run"]);
  scenarioDocument(sandbox, "SCEN-adr-unrun", ["TEST-adr-never-run"]);
  const floors = [
    ["ADR-floor-stated-firm", "firmness: firm\n", "tested"],
    ["ADR-floor-by-origin", "", "tested"],
    ["ADR-floor-stated-default", "firmness: default\n", "unverified"],
    ["ADR-floor-agent", "origin:\n  kind: agent\n", "unverified"],
    [
      "ADR-floor-approved",
      "origin:\n  kind: agent\n  approved_by: maintainer\n",
      "unverified",
    ],
  ] as const;
  for (const [id, extra] of floors)
    plainAdr(sandbox, id, extra, ["SCEN-adr-unrun"]);
  // Gives the branch a receipt, so the statuses have a proved snapshot.
  plainAdr(sandbox, "ADR-floor-ran", "firmness: firm\n", ["SCEN-adr-ran"]);
  await ok(sandbox, ["sync"]);
  await proofSymbol(sandbox, ["TEST-adr-run"]);
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const statuses = await adrStatuses(
    sandbox,
    floors.map(([id]) => id),
    "TEST-adr-run",
  );
  for (const [id, , floor] of floors) {
    const status = statuses[id] as AdrStatus;
    assert.strictEqual(
      status.requiredEvidence,
      floor,
      `${id}: ${JSON.stringify(status)}`,
    );
    assert.strictEqual(
      status.proofStatus,
      floor === "tested" ? "incomplete" : "satisfied",
      `${id}: ${JSON.stringify(status)}`,
    );
  }
}

const KEPT_FIELDS = [
  "semantic_text",
  "semantic_inventory",
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
  "logic_claims",
  "proof_exempt",
  "proof_exempt_reason",
  "required_evidence",
] as const;

async function compiled(
  sandbox: TestSandbox,
  id: string,
): Promise<{ fields: Record<string, unknown>; links: string[] }> {
  const entity = await kibi(sandbox, ["query", "adr", "--id", id]);
  assert.strictEqual(entity.exitCode, 0, entity.stdout + entity.stderr);
  const [row] = JSON.parse(entity.stdout) as Record<string, unknown>[];
  assert.ok(row, entity.stdout);
  const related = await kibi(sandbox, ["query", "--relationships", id]);
  assert.strictEqual(related.exitCode, 0, related.stdout + related.stderr);
  const links = (JSON.parse(related.stdout) as { type: string; to: string }[])
    .map((link) => `${link.type} ${link.to}`)
    .sort();
  return {
    fields: Object.fromEntries(KEPT_FIELDS.map((key) => [key, row[key]])),
    links,
  };
}

/** An upsert that names only the title keeps everything else the ADR had. */
async function checkKeptFields(sandbox: TestSandbox): Promise<void> {
  const statement = "Random edits must match a full rebuild.";
  const reason = "Checked by the release rehearsal";
  write(
    sandbox,
    ".kb/facts/FACT-adr-kept-subject.md",
    "---\nid: FACT-adr-kept-subject\ntitle: kept\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: sandbox.kept\n---\n\nThe subject.\n",
  );
  scenarioDocument(sandbox, "SCEN-adr-kept", []);
  const authored = await analyze(sandbox, "ADR-kept-authored", statement);
  write(
    sandbox,
    ".kb/adr/ADR-kept-authored.md",
    adrDocument("ADR-kept-authored", statement, authored, [
      ["specified_by", "SCEN-adr-kept"],
      ["constrains", "FACT-adr-kept-subject"],
    ])
      .replace("firmness: firm\n", "firmness: default\n")
      // No fact grounds the claim here, so the ledger does not call it modeled.
      .replace("status: modeled", "status: missing")
      .replace(
        "required_evidence: proved\n",
        `required_evidence: proved\nproof_exempt: true\nproof_exempt_reason: ${reason}\n`,
      ),
  );
  await ok(sandbox, ["sync"]);
  const written = await analyze(sandbox, "ADR-kept-upserted", statement);
  await json(sandbox, ["upsert"], {
    type: "adr",
    id: "ADR-kept-upserted",
    properties: {
      title: statement,
      status: "accepted",
      required_evidence: "proved",
      proof_exempt: true,
      proof_exempt_reason: reason,
      semantic_text: statement,
      logic_claims: [written.claimKey],
      semantic_inventory_version: "kibi.semantic-inventory.v1",
      semantic_source_field: "semantic_text",
      semantic_source_hash: written.sourceHash,
      semantic_inventory: [
        {
          claim_key: written.claimKey,
          claim_text: written.claimText,
          role: written.role,
          status: "missing",
          span: { start: 0, end: written.end },
        },
      ],
    },
    relationships: [
      {
        type: "specified_by",
        from: "ADR-kept-upserted",
        to: "SCEN-adr-kept",
      },
      {
        type: "constrains",
        from: "ADR-kept-upserted",
        to: "FACT-adr-kept-subject",
      },
    ],
    document: { body: "A decision recorded through upsert." },
  });
  for (const [id, claim] of [
    ["ADR-kept-authored", authored],
    ["ADR-kept-upserted", written],
  ] as const) {
    await ok(sandbox, ["sync"]);
    const before = await compiled(sandbox, id);
    for (const key of KEPT_FIELDS)
      assert.ok(before.fields[key] !== undefined, `${id} lost ${key} in sync`);
    assert.match(
      JSON.stringify(before.fields.logic_claims),
      RegExp(claim.claimKey),
    );
    assert.deepStrictEqual(before.links, [
      "constrains FACT-adr-kept-subject",
      "specified_by SCEN-adr-kept",
    ]);
    await json(sandbox, ["upsert"], {
      type: "adr",
      id,
      properties: { title: statement, status: "accepted" },
    });
    assert.deepStrictEqual(await compiled(sandbox, id), before, `${id} upsert`);
    await ok(sandbox, ["sync", "--rebuild"]);
    assert.deepStrictEqual(await compiled(sandbox, id), before, `${id} sync`);
  }
}

/** A failing command and everything it printed. */
async function refused(sandbox: TestSandbox, args: string[]): Promise<string> {
  const result = await kibi(sandbox, args, { timeoutMs: 240000 });
  assert.notStrictEqual(result.exitCode, 0, result.stdout + result.stderr);
  return result.stdout + result.stderr;
}

async function output(sandbox: TestSandbox, args: string[]): Promise<string> {
  const result = await kibi(sandbox, args, { timeoutMs: 240000 });
  assert.strictEqual(result.exitCode, 0, result.stdout + result.stderr);
  return result.stdout + result.stderr;
}

async function upsertRefusal(
  sandbox: TestSandbox,
  input: unknown,
): Promise<string> {
  const request = join(sandbox.repoDir, ".request.json");
  writeFileSync(request, JSON.stringify(input));
  return refused(sandbox, ["upsert", "--input", request]);
}

/**
 * An ADR that carries a ledger is held to the requirement's boundary on every
 * route, so it never reads proved for words nothing proved.
 */
async function checkHeldLedger(
  sandbox: TestSandbox,
): Promise<Record<string, string>> {
  await provisionRunner(sandbox);
  const boundary = CLAIMS[0] as Claim;
  const added = "The domain layer must never read the clock.";
  const widened = `${boundary.statement} ${added}`;
  const analysis = await analyze(sandbox, "ADR-ledger", boundary.statement);
  write(
    sandbox,
    ".kb/facts/FACT-adr-ledger-subject.md",
    `---\nid: FACT-adr-ledger-subject\ntitle: ledger\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: sandbox.${boundary.property}\n---\n\nThe subject.\n`,
  );
  const ids = ["ADR-ledger", "ADR-migrated", "ADR-no-ledger"];
  for (const id of ids) {
    write(
      sandbox,
      `.kb/facts/FACT-${id}.md`,
      `---\nid: FACT-${id}\ntitle: ${id} set\ntype: fact\nstatus: active\nfact_kind: property_value\nsubject_key: sandbox.${boundary.property}\nproperty_key: ${boundary.property}\nvalue_type: set\noperator: ${boundary.operator}\nvalue_set: ${JSON.stringify(boundary.members)}\nclaim_key: ${analysis.claimKey}\nclaim_text: ${JSON.stringify(analysis.claimText)}\n---\n\nThe members.\n`,
    );
    scenarioDocument(sandbox, `SCEN-${id}`, [
      "TEST-adr-run",
      "TEST-adr-certificate",
    ]);
    const document = adrDocument(id, boundary.statement, analysis, [
      ["specified_by", `SCEN-${id}`],
      ["constrains", "FACT-adr-ledger-subject"],
      ["requires_property", `FACT-${id}`],
    ]);
    write(
      sandbox,
      `.kb/adr/${id}.md`,
      // The same decision without its ledger: still valid, never proved.
      // ADR-ledger is not firm, so an upsert may restate it.
      id === "ADR-ledger"
        ? document.replace("firmness: firm\n", "firmness: default\n")
        : id === "ADR-no-ledger"
          ? document.replace(
              /semantic_inventory_version:[\s\S]*?(?=links:)/,
              "",
            )
          : document,
    );
  }
  write(
    sandbox,
    ".kb/tests/TEST-adr-certificate.md",
    testDocument(
      "TEST-adr-certificate",
      "unit",
      `${boundary.contract}  proves:\n    - ${analysis.claimKey}\n`,
    ),
  );
  await ok(sandbox, ["sync"]);
  await proofSymbol(sandbox, ["TEST-adr-run", "TEST-adr-certificate"]);
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const proved = await adrStatuses(sandbox, ids, "TEST-adr-run");
  assert.strictEqual(proved["ADR-ledger"]?.evidenceLevel, "proved");
  assert.strictEqual(proved["ADR-migrated"]?.evidenceLevel, "proved");
  assert.strictEqual(proved["ADR-no-ledger"]?.evidenceLevel, "tested");

  // The staged check and sync refuse a statement the ledger does not cover.
  for (const args of [
    ["add", "-A"],
    ["commit", "-qm", "proved decisions"],
  ])
    execFileSync("git", args, { cwd: sandbox.repoDir, env: sandbox.env });
  const file = join(sandbox.repoDir, ".kb/adr/ADR-migrated.md");
  const original = readFileSync(file, "utf8");
  write(
    sandbox,
    ".kb/adr/ADR-migrated.md",
    original.replace(
      `semantic_text: ${JSON.stringify(boundary.statement)}`,
      `semantic_text: ${JSON.stringify(widened)}`,
    ),
  );
  const staged = await refused(sandbox, ["check", "--staged"]);
  const synced = await output(sandbox, ["sync"]);
  assert.match(synced, /with the ADR's id and complete prose/);
  assert.match(await refused(sandbox, ["check"]), /source-quarantined/);

  // kibi migrate re-derives the ledger: the added claim is unproved.
  await ok(sandbox, ["migrate", "--yes"]);
  assert.match(readFileSync(file, "utf8"), /never read the clock\n/);
  assert.doesNotMatch(
    await output(sandbox, ["sync"]),
    /INVENTORY_INGESTION_FAILED/,
  );

  // A ledger that leaves out one of the statement's claims is refused too.
  const partial = await upsertRefusal(sandbox, {
    type: "adr",
    id: "ADR-omits",
    properties: {
      title: widened,
      status: "accepted",
      semantic_text: widened,
      logic_claims: [analysis.claimKey],
      semantic_inventory_version: "kibi.semantic-inventory.v1",
      semantic_source_field: "semantic_text",
      semantic_source_hash: createHash("sha256").update(widened).digest("hex"),
      semantic_inventory: [
        {
          claim_key: analysis.claimKey,
          claim_text: analysis.claimText,
          role: analysis.role,
          status: "missing",
          span: { start: 0, end: analysis.end },
        },
      ],
    },
  });

  // An upsert that only restates the decision re-derives the stored ledger.
  await json(sandbox, ["upsert"], {
    type: "adr",
    id: "ADR-ledger",
    properties: { semantic_text: widened },
  });
  const rewritten = readFileSync(
    join(sandbox.repoDir, ".kb/adr/ADR-ledger.md"),
    "utf8",
  );
  assert.match(
    rewritten,
    RegExp(createHash("sha256").update(widened).digest("hex")),
  );
  assert.match(rewritten, /never read the clock\n/);
  // Dropping a grounded claim from the statement cannot be re-derived.
  const dropped = await upsertRefusal(sandbox, {
    type: "adr",
    id: "ADR-ledger",
    properties: { semantic_text: added },
  });
  await ok(sandbox, ["sync", "--refresh-symbol-coordinates"]);
  await ok(sandbox, ["prove", "--all"]);
  const after = await adrStatuses(
    sandbox,
    ["ADR-ledger", "ADR-migrated"],
    "TEST-adr-run",
  );
  for (const status of Object.values(after)) {
    assert.strictEqual(status.evidenceLevel, "tested", JSON.stringify(status));
    assert.strictEqual(status.proofStatus, "incomplete");
  }
  return { staged, synced, partial, dropped };
}

const LINKED_FIELDS = [
  "semantic_text",
  "semantic_clauses",
  "retired_reason",
] as const;

const DECISION_LINKS = [
  "requires_predicate FACT-adr-link-predicate",
  "requires_rule FACT-adr-link-rule",
  "verified_by TEST-adr-link",
];

/** Every link and field an ADR states is still there after sync and upsert. */
async function checkKeptLinks(sandbox: TestSandbox): Promise<void> {
  const clauses = [
    "The store is append only",
    "a rewrite replaces the whole file",
  ];
  const statement = `${clauses.join(" and ")}.`;
  const reason = "The store was removed with the file backend";
  write(
    sandbox,
    ".kb/facts/FACT-adr-link-predicate.md",
    "---\nid: FACT-adr-link-predicate\ntitle: predicate\ntype: fact\nstatus: active\nfact_kind: predicate\npolarity: assert\ncanonical_key: store_mode(sandbox.store,append_only)\npredicate_name: store_mode\npredicate_args:\n  - sandbox.store\n  - append_only\npredicate_namespace: sandbox\n---\n\nThe predicate.\n",
  );
  write(
    sandbox,
    ".kb/facts/FACT-adr-link-rule-schema.md",
    "---\nid: FACT-adr-link-rule-schema\ntitle: kibi.logic.v1 rule schema\ntype: fact\nstatus: active\nfact_kind: rule_schema\nrule_name: kibi.logic.v1\nargument_names:\n  - rule_ir\nargument_types:\n  - logic_ir\n---\n\nThe schema.\n",
  );
  write(
    sandbox,
    ".kb/facts/FACT-adr-link-rule.md",
    `---
id: FACT-adr-link-rule
title: rule
type: fact
status: active
fact_kind: rule
rule_ir:
  version: kibi.logic.v1
  kind: rule
  modality: oblige
  head:
    kind: atom
    name: abstain_from_candidates
    args:
      - kind: var
        name: V1
        type: candidate_set
  body:
    kind: atom
    name: leading_candidates_within_margin
    args:
      - kind: var
        name: V1
        type: candidate_set
  variables:
    - name: V1
      type: candidate_set
      quantifier: forall
rule_hash: 17bcf8f82356dc300ebccdb6e4074901b385fa116cfb5d1d2b906260fbffd7fd
semantic_key: SEM-17BCF8F82356DC300EBCCDB6
rule_schema_id: FACT-adr-link-rule-schema
rule_name: kibi.logic.v1
canonical_key: SEM-17BCF8F82356DC300EBCCDB6
---

The rule.
`,
  );
  const front = `type: adr\nstatus: deprecated\nsemantic_text: ${JSON.stringify(statement)}\nsemantic_clauses: ${JSON.stringify(clauses)}\nretired_reason: ${reason}\n`;
  write(
    sandbox,
    ".kb/adr/ADR-link-authored.md",
    `---\nid: ADR-link-authored\ntitle: authored\n${front}links:\n${DECISION_LINKS.map(
      (link) => link.split(" "),
    )
      .map(([type, target]) => `  - type: ${type}\n    target: ${target}`)
      .join("\n")}\n---\n\nA decision.\n`,
  );
  write(
    sandbox,
    ".kb/tests/TEST-adr-link.md",
    "---\nid: TEST-adr-link\ntitle: link\ntype: test\nstatus: pending\nlinks:\n  - type: validates\n    target: ADR-link-authored\n---\n\nChecks the decision.\n",
  );
  await ok(sandbox, ["sync"]);
  await json(sandbox, ["upsert"], {
    type: "adr",
    id: "ADR-link-upserted",
    properties: {
      title: "upserted",
      status: "deprecated",
      semantic_text: statement,
      semantic_clauses: clauses,
      retired_reason: reason,
    },
    relationships: DECISION_LINKS.map((link) => link.split(" ")).map(
      ([type, to]) => ({ type, from: "ADR-link-upserted", to }),
    ),
    document: { body: "A decision recorded through upsert." },
  });
  await json(sandbox, ["upsert"], {
    type: "test",
    id: "TEST-adr-link",
    properties: { title: "link", status: "pending" },
    relationships: [
      { type: "validates", from: "TEST-adr-link", to: "ADR-link-upserted" },
    ],
  });
  const query = async (...args: string[]) => {
    const result = await kibi(sandbox, ["query", ...args]);
    assert.strictEqual(result.exitCode, 0, result.stdout + result.stderr);
    return result.stdout;
  };
  const read = async (id: string) => {
    const entity = await query("adr", "--id", id);
    const related = await query("--relationships", id);
    const validated = await query("--relationships", "TEST-adr-link");
    const [row] = JSON.parse(entity) as Record<string, unknown>[];
    assert.ok(row, entity);
    return {
      fields: Object.fromEntries(LINKED_FIELDS.map((key) => [key, row[key]])),
      links: (JSON.parse(related) as { type: string; to: string }[])
        .map((link) => `${link.type} ${link.to}`)
        .filter((link) => !link.startsWith("validates "))
        .sort(),
      validated: (
        JSON.parse(validated) as { type: string; to: string }[]
      ).filter((link) => link.type === "validates" && link.to === id).length,
    };
  };
  for (const id of ["ADR-link-authored", "ADR-link-upserted"]) {
    await ok(sandbox, ["sync"]);
    const before = await read(id);
    assert.deepStrictEqual(before.links, DECISION_LINKS, id);
    assert.strictEqual(before.validated, 1, id);
    assert.strictEqual(before.fields.retired_reason, reason, id);
    for (const clause of clauses)
      assert.match(
        JSON.stringify(before.fields.semantic_clauses),
        RegExp(clause),
      );
    await json(sandbox, ["upsert"], {
      type: "adr",
      id,
      properties: { title: id, status: "deprecated" },
    });
    assert.deepStrictEqual(await read(id), before, `${id} upsert`);
    await ok(sandbox, ["sync", "--rebuild"]);
    assert.deepStrictEqual(await read(id), before, `${id} sync`);
  }
}

/** Front matter of an ADR that used to be ignored and is refused now. */
const REFUSED_FIELDS = [
  ['proof_exempt: "yes"', "Invalid proof_exempt; expected true or false"],
  [
    'proof_exempt_reason: ""',
    "Invalid proof_exempt_reason; expected a non-empty string",
  ],
  ['retired_reason: ""', "Invalid retired_reason; expected a non-empty string"],
  ["semantic_text: 5", "/semantic_text: must be string"],
  [
    "semantic_source_field: body",
    "/semantic_source_field: must be equal to one of the allowed values",
  ],
  ["semantic_source_hash: 5", "/semantic_source_hash: must be string"],
  [
    "semantic_inventory_version: v0",
    "/semantic_inventory_version: must be equal to constant",
  ],
] as const;

async function checkRefusedFields(
  sandbox: TestSandbox,
): Promise<Record<string, string>> {
  for (const [index, [field]] of REFUSED_FIELDS.entries())
    write(
      sandbox,
      `.kb/adr/ADR-refused-${index}.md`,
      `---\nid: ADR-refused-${index}\ntitle: refused\ntype: adr\nstatus: accepted\n${field}\n---\n\nA decision.\n`,
    );
  const synced = await output(sandbox, ["sync"]);
  const checked = await refused(sandbox, ["check"]);
  return { synced, checked };
}

/** Provisions one boundary of the ladder and checks what the ADRs earn. */
export async function checkAdrEvidenceBoundary(
  sandbox: TestSandbox,
  boundary: Boundary,
): Promise<Record<string, string>> {
  const printed = await {
    "every-scenario": checkEveryScenario,
    "every-claim": checkEveryClaim,
    "default-floor": checkDefaultFloor,
    "kept-fields": checkKeptFields,
    "held-ledger": checkHeldLedger,
    "kept-links": checkKeptLinks,
    "refused-fields": checkRefusedFields,
  }[boundary](sandbox);
  return printed ?? {};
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

  describe("E2E: ADR evidence ladder boundaries", () => {
    let tarballs: Tarballs;
    const sandboxes: TestSandbox[] = [];

    before(
      async () => {
        tarballs = await packAll();
      },
      { timeout: 240000 },
    );

    after(
      async () => {
        for (const sandbox of sandboxes) await sandbox.cleanup();
      },
      { timeout: 120000 },
    );

    for (const [boundary, title] of [
      ["every-scenario", "one scenario without a receipt is not tested"],
      ["every-claim", "one claim without a certificate is not proved"],
      ["default-floor", "the floor without required_evidence is firmness"],
      ["kept-fields", "sync and upsert keep the fields an ADR is graded from"],
    ] as const) {
      it(title, { timeout: 600000 }, async (testContext) => {
        await inNewSandbox(testContext, boundary);
      });
    }

    // Titled one by one: changeset claims link these tests by their titles.
    it(
      "an ADR ledger is held to the requirement boundary",
      { timeout: 600000 },
      async (testContext) => {
        const printed = await inNewSandbox(testContext, "held-ledger");
        if (!printed) return;
        assert.match(printed.staged ?? "", /does not match the ADR's prose/);
        assert.match(
          printed.synced ?? "",
          /ADR-migrated\.md \[INVENTORY_INGESTION_FAILED\]\n.*semantic_source_hash must equal/,
        );
        assert.match(
          printed.partial ?? "",
          /semantic_inventory must contain exactly 2/,
        );
        assert.match(
          printed.dropped ?? "",
          /modeled semantic_inventory entries \(0\) must equal logical grounding relationships \(1\)/,
        );
      },
    );
    it(
      "sync and upsert keep every ADR link and claim field",
      { timeout: 600000 },
      async (testContext) => {
        await inNewSandbox(testContext, "kept-links");
      },
    );
    it(
      "malformed ADR claim front matter is refused",
      { timeout: 600000 },
      async (testContext) => {
        const printed = await inNewSandbox(testContext, "refused-fields");
        if (!printed) return;
        for (const [index, [, message]] of REFUSED_FIELDS.entries()) {
          const file = `.kb/adr/ADR-refused-${index}.md`;
          const error = message.startsWith("/")
            ? `Entity validation failed: ${message}`
            : message;
          assert.ok(
            printed.synced?.includes(
              `${file} [SOURCE_EXTRACTION_FAILED]\n    ${error}\n    Fix: Fix the front matter of ${file}`,
            ),
            printed.synced,
          );
        }
        assert.match(printed.checked ?? "", /source-quarantined/);
      },
    );

    async function inNewSandbox(
      testContext: { skip(message: string): void },
      boundary: Boundary,
    ): Promise<Record<string, string> | undefined> {
      if (!checkPrologAvailable()) {
        testContext.skip("SWI-Prolog is unavailable");
        return;
      }
      const sandbox = createSandbox();
      sandboxes.push(sandbox);
      await sandbox.install(tarballs);
      await sandbox.initGitRepo();
      await kibi(sandbox, ["init", "--no-hooks"]);
      return checkAdrEvidenceBoundary(sandbox, boundary);
    }
  });
}
