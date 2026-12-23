import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  adviseProse,
  checkViolations,
  coverageRows,
  createConsumerWorkspace,
  doc,
  semanticFrontMatter,
} from "./workspace.js";

/**
 * A requirement that names the members of a domain Kibi reads from the code
 * must cover every member: the fact names each one and a passing test
 * records a case witness for each. The check, the commit gate and the proof
 * all say so when the code gains a member.
 */

let workspace: ConsumerWorkspace | undefined;

/** Workspaces a test replaced with another; each is cleaned up too. */
const spare: ConsumerWorkspace[] = [];

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
  for (const left of spare.splice(0)) left.cleanup();
});

const RULE = "domain-member-uncovered";
const PROSE = "Every notifier channel must be supported.";
const INTEGRATION = "channel-proof";
const PLAN_ENV = "CHANNEL_PROOF_MEMBERS";
const TEST = "TEST-channels";
const SUBJECT = "notifier.channels";
const PROPERTY = "supported";

const RECORDER = pathToFileURL(
  join(KIBI_CLI, "../../dist/public/proof-certificates.js"),
).href;

/** The project's proof command: it witnesses the members the plan lists. */
const PROOF_COMMAND = `import { writeFileSync } from "node:fs";
import { recordCaseWitness } from ${JSON.stringify(RECORDER)};
const members = JSON.parse(process.env.${PLAN_ENV} ?? "[]");
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
for (const testId of selected) {
  for (const member of members) {
    recordCaseWitness({
      version: "kibi.case-witness.v1",
      test_id: testId,
      subject: ${JSON.stringify(SUBJECT)},
      property: ${JSON.stringify(PROPERTY)},
      value: [member],
      outcome: "success",
    });
  }
}
export function channelProof() {}
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) {
  writeFileSync(reportPath, JSON.stringify({
    version: "kibi.proof-test-report.v1",
    tests: selected.map((testId) => ({
      test_id: testId,
      outcome: "passed",
      steps: [{ step_index: 1, command: ["node", "scripts/channel-proof.mjs", testId], outcome: "passed", exit_code: 0 }],
    })),
  }));
}
`;

function channels(members: readonly string[]): string {
  return `export const CHANNELS = ${JSON.stringify(members)};\n`;
}

function setFact(members: readonly string[], claim: Json): string {
  return doc(`
id: FACT-CHANNELS
title: The notifier channels
type: fact
status: active
fact_kind: property_value
subject_key: ${SUBJECT}
property_key: ${PROPERTY}
operator: eq
value_type: set
value_set:
${members.map((member) => `  - ${member}`).join("\n")}
domain_source: SYM-channels
claim_key: ${claim.claim_key}
claim_text: ${claim.claim_text}
`);
}

function seed(ws: ConsumerWorkspace, members: readonly string[]): Json {
  const { contract, propositions } = adviseProse(ws, PROSE);
  const [claim] = propositions;
  if (claim === undefined || propositions.length !== 1)
    throw new Error(`expected one proposition, got ${propositions.length}`);
  ws.write("src/channels.ts", channels(members));
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-channels",
      "    title: CHANNELS",
      "    sourceFile: src/channels.ts",
      "    symbol_role: behavioral",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-CHANNELS",
      "      - type: covered_by",
      `        target: ${TEST}`,
      "  - id: SYM-channels-test",
      "    title: channelProof",
      "    sourceFile: scripts/channel-proof.mjs",
      "    symbol_role: behavioral",
      "    relationships:",
      "      - type: executable_for",
      `        target: ${TEST}`,
      "",
    ].join("\n"),
  );
  ws.write(
    ".kb/facts/FACT-CHANNELS-SUBJECT.md",
    doc(`
id: FACT-CHANNELS-SUBJECT
title: Notifier channels
type: fact
status: active
fact_kind: subject
subject_key: ${SUBJECT}
`),
  );
  ws.write(".kb/facts/FACT-CHANNELS.md", setFact(members, claim));
  ws.write(
    ".kb/facts/FACT-CHANNELS-FAX.md",
    doc(`
id: FACT-CHANNELS-FAX
title: A channel nobody supports
type: fact
status: active
fact_kind: property_value
subject_key: ${SUBJECT}
property_key: ${PROPERTY}
operator: includes
value_type: set
value_set:
  - fax
`),
  );
  ws.write(
    ".kb/scenarios/SCEN-CHANNELS-FAX.md",
    doc(`
id: SCEN-CHANNELS-FAX
title: An unsupported channel is refused
type: scenario
status: active
expects: rejection
links:
  - type: assumes
    target: FACT-CHANNELS-FAX
`),
  );
  ws.write(
    ".kb/scenarios/SCEN-CHANNELS.md",
    doc(`
id: SCEN-CHANNELS
title: Every channel delivers
type: scenario
status: active
expects: success
`),
  );
  ws.write(
    ".kb/requirements/REQ-CHANNELS.md",
    doc(
      `
id: REQ-CHANNELS
title: Every notifier channel is supported
type: req
status: open
priority: must
${semanticFrontMatter(PROSE, contract, [{ ...claim, status: "modeled" }])}
links:
  - type: constrains
    target: FACT-CHANNELS-SUBJECT
  - type: requires_property
    target: FACT-CHANNELS
  - type: specified_by
    target: SCEN-CHANNELS
  - type: specified_by
    target: SCEN-CHANNELS-FAX
`,
      PROSE,
    ),
  );
  ws.write(
    `.kb/tests/${TEST}.md`,
    doc(
      `
id: ${TEST}
title: Channels deliver
type: test
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: ${INTEGRATION}
  required_proofs:
    - symbol_id: SYM-channels-test
      target: default
  success_policy: all_required_first_attempt
links:
  - type: validates
    target: SCEN-CHANNELS
  - type: validates
    target: SCEN-CHANNELS-FAX
`,
      "Sends through every channel.",
    ),
  );
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify(
      {
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: INTEGRATION,
            producer: "command",
            command: ["node", "scripts/channel-proof.mjs"],
            targets: ["default"],
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  ws.write("scripts/channel-proof.mjs", PROOF_COMMAND);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "channels");
  ws.sync();
  return claim;
}

function prove(ws: ConsumerWorkspace, witnessed: readonly string[]): void {
  const run = ws.kibi(["prove", "--all"], {
    env: { [PLAN_ENV]: JSON.stringify(witnessed) },
  });
  expect({ status: run.status, stderr: run.stderr }).toMatchObject({
    status: 0,
  });
}

const GAP = "domain_member_unwitnessed";

/** The requirement's row in kibi coverage: its gaps, status and level. */
function proofOf(ws: ConsumerWorkspace) {
  const row = coverageRows(ws).get("REQ-CHANNELS");
  if (row === undefined) throw new Error("REQ-CHANNELS has no coverage row");
  return {
    gaps: row.proofGaps,
    status: String(row.proofStatus),
    level: String(row.evidenceLevel),
    unwitnessed: JSON.stringify(row.proofStages.domainCoverage),
  };
}

type StagedResult = {
  violations?: Array<{ rule: string; message?: string }>;
  structuredContent?: StagedResult;
};

function stagedViolations(ws: ConsumerWorkspace): {
  status: number | null;
  rules: string[];
  text: string;
} {
  const run = ws.kibi(["check", "--staged", "--format", "json"]);
  let rules: string[] = [];
  try {
    const parsed = JSON.parse(run.stdout) as StagedResult;
    rules = ((parsed.structuredContent ?? parsed).violations ?? []).map(
      (violation) => violation.rule,
    );
  } catch {
    // Text output: the rule name is in it.
  }
  return { status: run.status, rules, text: `${run.stdout}${run.stderr}` };
}

describe("a requirement that names a code-read domain covers every member", () => {
  test("the check, the commit gate and the proof follow the domain as the code grows", () => {
    const ws = createConsumerWorkspace("kibi-domain-coverage-");
    workspace = ws;
    const claim = seed(ws, ["email", "sms"]);

    // The fact names both members but no test witnessed either yet.
    const unproven = checkViolations(ws, RULE);
    expect(unproven.map((violation) => violation.entityId)).toEqual([
      "REQ-CHANNELS",
    ]);
    expect(unproven[0]?.description).toContain(
      "no passing test records a case witness for email, sms",
    );

    // The proof says the same: not proved, at no tested level, while a
    // member the fact names has no witness.
    const before = proofOf(ws);
    expect(before.gaps).toContain(GAP);
    expect(before.status).not.toBe("tested");
    expect(["tested", "proved"]).not.toContain(before.level);
    expect(before.unwitnessed).toContain("email");

    // Witnessing each member clears it.
    prove(ws, ["email", "sms"]);
    expect(checkViolations(ws, RULE)).toEqual([]);
    // Every member named and witnessed: nothing else is open, so the
    // requirement is tested.
    const proved = proofOf(ws);
    expect(proved.gaps).toEqual([]);
    expect(proved.status).toBe("tested");
    expect(proved.level).toBe("tested");

    // The code gains a channel; no requirement, fact or test changes. The
    // commit gate refuses the commit that adds it.
    ws.write("src/channels.ts", channels(["email", "sms", "push"]));
    ws.git("add", "src/channels.ts");
    const gate = stagedViolations(ws);
    expect(gate.status).toBe(1);
    expect(gate.text).toContain(RULE);
    expect(gate.text).toContain("push");
    ws.git("commit", "-q", "-m", "add push");

    // The ladder holds the requirement to the code's members too: with
    // push only in the code, it is no longer tested.
    const grownProof = proofOf(ws);
    expect(grownProof.gaps).toContain("domain_member_unnamed");
    expect(grownProof.status).not.toBe("tested");
    expect(["tested", "proved"]).not.toContain(grownProof.level);
    expect(grownProof.unwitnessed).toContain("push");

    // kibi check reports it too, naming what is missing.
    const grown = checkViolations(ws, RULE);
    expect(grown).toHaveLength(1);
    expect(grown[0]?.description).toContain(
      "the code also has push, which the fact does not name",
    );

    // Naming the member is not enough: a test must witness it.
    ws.write(
      ".kb/facts/FACT-CHANNELS.md",
      setFact(["email", "sms", "push"], claim),
    );
    ws.sync();
    prove(ws, ["email", "sms"]);
    const open = proofOf(ws);
    expect(open.gaps).toContain(GAP);
    expect(["tested", "proved"]).not.toContain(open.level);
    expect(open.unwitnessed).toContain("push");
    expect(open.unwitnessed).not.toContain("email");
    const unwitnessed = checkViolations(ws, RULE);
    expect(unwitnessed).toHaveLength(1);
    expect(unwitnessed[0]?.description).toContain(
      "no passing test records a case witness for push",
    );
    expect(unwitnessed[0]?.description).not.toContain(
      "which the fact does not name",
    );

    prove(ws, ["email", "sms", "push"]);
    expect(checkViolations(ws, RULE)).toEqual([]);
    const regrown = proofOf(ws);
    expect(regrown.gaps).toEqual([]);
    expect(regrown.level).toBe("tested");

    // A member the code dropped is reported while the fact still names it.
    ws.write("src/channels.ts", channels(["email", "sms"]));
    const dropped = checkViolations(ws, RULE);
    expect(dropped[0]?.description).toContain(
      "the fact names push, which the code no longer has",
    );
  }, 600_000);

  test("the commit gate judges the staged change, not the working tree", () => {
    const ws = createConsumerWorkspace("kibi-domain-staged-");
    workspace = ws;
    const claim = seed(ws, ["email", "sms"]);
    prove(ws, ["email", "sms"]);
    const settled = () => {
      ws.write("src/channels.ts", channels(["email", "sms"]));
      ws.write(".kb/facts/FACT-CHANNELS.md", setFact(["email", "sms"], claim));
      ws.git("add", "-A");
    };
    settled();
    expect(stagedViolations(ws).rules).toEqual([]);

    // The staged change adds push; the working tree no longer has it.
    ws.write("src/channels.ts", channels(["email", "sms", "push"]));
    ws.git("add", "src/channels.ts");
    ws.write("src/channels.ts", channels(["email", "sms"]));
    const added = stagedViolations(ws);
    expect(added.status).toBe(1);
    expect(added.rules).toContain(RULE);
    expect(added.text).toContain("push");
    settled();

    // The staged change adds only a comment; push sits unstaged.
    ws.write("src/channels.ts", `// comment\n${channels(["email", "sms"])}`);
    ws.git("add", "src/channels.ts");
    ws.write(
      "src/channels.ts",
      `// comment\n${channels(["email", "sms", "push"])}`,
    );
    expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
    settled();

    // The staged change drops sms from the code; the working tree keeps it.
    ws.write("src/channels.ts", channels(["email"]));
    ws.git("add", "src/channels.ts");
    ws.write("src/channels.ts", channels(["email", "sms"]));
    const dropped = stagedViolations(ws);
    expect(dropped.status).toBe(1);
    expect(dropped.text).toContain("sms, which the code no longer has");
    settled();

    // Staging only the fact that names the domain brings its requirement
    // into scope: dropping a member from it is judged against the code.
    ws.write(".kb/facts/FACT-CHANNELS.md", setFact(["email"], claim));
    ws.git("add", ".kb/facts/FACT-CHANNELS.md");
    const factOnly = stagedViolations(ws);
    expect(factOnly.status).toBe(1);
    expect(factOnly.rules).toContain(RULE);
    expect(factOnly.text).toContain("sms, which the fact does not name");
  }, 600_000);

  test("the commit gate reads the staged code from the index, whatever the repository holds", () => {
    const ws = createConsumerWorkspace("kibi-domain-tree-");
    workspace = ws;
    seed(ws, ["email", "sms"]);
    prove(ws, ["email", "sms"]);
    const reset = () => ws.git("reset", "-q", "--hard", "HEAD");

    // A repository over 64 MiB: the commit gate reads only the domain's
    // files, not an archive of the whole tree.
    for (let blob = 0; blob < 9; blob += 1)
      writeFileSync(
        join(ws.root, `big-${blob}.bin`),
        randomBytes(8 * 1024 * 1024),
      );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "a large repository");
    ws.write("src/channels.ts", `// comment\n${channels(["email", "sms"])}`);
    ws.git("add", "src/channels.ts");
    expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
    ws.write("src/channels.ts", channels(["email", "sms", "push"]));
    ws.git("add", "src/channels.ts");
    expect(stagedViolations(ws).rules).toContain(RULE);
    reset();

    // export-ignore keeps a file out of an archive, not out of the commit.
    ws.write(".gitattributes", "src/channels.ts export-ignore\n");
    ws.git("add", ".gitattributes");
    ws.git("commit", "-q", "-m", "export-ignore the domain");
    ws.write("src/channels.ts", `// comment\n${channels(["email", "sms"])}`);
    ws.git("add", "src/channels.ts");
    expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
    reset();
  }, 600_000);

  test("the commit gate follows what the domain imports, and where the manifest says it lives", () => {
    const ws = createConsumerWorkspace("kibi-domain-imports-");
    workspace = ws;
    seed(ws, ["email", "sms"]);
    prove(ws, ["email", "sms"]);
    const reset = () => ws.git("reset", "-q", "--hard", "HEAD");

    // The domain spreads a list another module owns.
    ws.write(
      "src/channels.ts",
      'import { EXTRA } from "./extra.ts";\nexport const CHANNELS = ["email", "sms", ...EXTRA];\n',
    );
    ws.write("src/extra.ts", "export const EXTRA: string[] = [];\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "spread the extra channels");
    ws.write("src/extra.ts", 'export const EXTRA: string[] = ["push"];\n');
    ws.git("add", "src/extra.ts");
    const imported = stagedViolations(ws);
    expect(imported.status).toBe(1);
    expect(imported.rules).toContain(RULE);
    expect(imported.text).toContain("push");
    reset();
    // A change to that module that adds no member passes.
    ws.write(
      "src/extra.ts",
      "// comment\nexport const EXTRA: string[] = [];\n",
    );
    ws.git("add", "src/extra.ts");
    expect(stagedViolations(ws).rules).not.toContain(RULE);
    reset();
    // Deleting the module the domain imports leaves the domain unreadable.
    ws.git("rm", "-q", "src/extra.ts");
    expect(stagedViolations(ws).rules).toContain(RULE);
    reset();

    // The domain file is a tracked symlink to the file that holds it.
    ws.git("mv", "src/channels.ts", "src/channels-impl.ts");
    ws.write("src/channels-impl.ts", channels(["email", "sms"]));
    symlinkSync("channels-impl.ts", join(ws.root, "src/channels.ts"));
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "link the domain file");
    ws.write("src/channels-impl.ts", channels(["email", "sms", "push"]));
    ws.git("add", "src/channels-impl.ts");
    const linked = stagedViolations(ws);
    expect(linked.rules).toContain(RULE);
    expect(linked.text).toContain("push");
    reset();
    ws.git("rm", "-q", "-f", "src/channels.ts");
    ws.git("mv", "src/channels-impl.ts", "src/channels.ts");
    ws.git("commit", "-q", "-m", "restore the domain file");

    // The domain file moves: the staged manifest names its new path, which
    // the store learns only at the next sync.
    const manifest = ws.read(".kb/symbols.yaml");
    ws.git("mv", "src/channels.ts", "src/notifier.ts");
    ws.write(
      ".kb/symbols.yaml",
      manifest.replace("src/channels.ts", "src/notifier.ts"),
    );
    ws.write("src/notifier.ts", `// moved\n${channels(["email", "sms"])}`);
    ws.git("add", "-A");
    const moved = stagedViolations(ws);
    expect(moved.rules).not.toContain(RULE);
    expect(moved.text).not.toContain("is not in the code");
    ws.write("src/notifier.ts", channels(["email", "sms", "push"]));
    ws.git("add", "src/notifier.ts");
    const movedWithPush = stagedViolations(ws);
    expect(movedWithPush.rules).toContain(RULE);
    expect(movedWithPush.text).toContain("push");
    reset();

    // A move the manifest does not follow says where to record it.
    ws.git("mv", "src/channels.ts", "src/notifier.ts");
    const unrecorded = stagedViolations(ws);
    expect(unrecorded.rules).toContain(RULE);
    expect(unrecorded.text).toContain("src/channels.ts");
    expect(unrecorded.text).toContain("sourceFile in .kb/symbols.yaml");
  }, 900_000);
});

/**
 * The commit gate reads each code-read domain, and every tracked file it
 * loads, from the staged index, and judges the requirement whenever a commit
 * stages any of those files. The domain here spreads a list another file
 * owns, reached the way the runtime reaches it.
 */

const MEMBERS = ["email", "sms"] as const;

function note(marker: string, comment: string): string {
  return comment === "" ? "" : `${marker} ${comment}\n`;
}

function owned(members: readonly string[]): string {
  return `export const ALL = ${JSON.stringify(members)};\n`;
}

/** Commit the working tree and refresh the store, leaving nothing staged. */
function settle(ws: ConsumerWorkspace, message: string): void {
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", message);
  ws.sync();
  ws.git("add", "-A");
  if (ws.git("status", "--porcelain") !== "")
    ws.git("commit", "-q", "-m", `${message}: knowledge`);
}

/**
 * A comment-only edit of the file the domain loads passes; a member added
 * there is refused; the working tree never decides either.
 */
function expectGateFollows(
  ws: ConsumerWorkspace,
  loaded: string,
  write: (comment: string, members: readonly string[]) => string,
): void {
  const reset = () => ws.git("reset", "-q", "--hard", "HEAD");
  // A file the read did not load changes nothing.
  ws.write("unrelated/notes.md", "notes\n");
  ws.write("unrelated/other.json", "{}\n");
  ws.git("add", "unrelated");
  expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
  reset();
  ws.write(loaded, write("comment", MEMBERS));
  ws.git("add", loaded);
  expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
  reset();
  ws.write(loaded, write("", [...MEMBERS, "push"]));
  ws.git("add", loaded);
  const added = stagedViolations(ws);
  expect(added.status).toBe(1);
  expect(added.rules).toContain(RULE);
  expect(added.text).toContain("push");
  // Staged members are the ones read, not the working tree's.
  ws.write(loaded, write("", MEMBERS));
  expect(stagedViolations(ws).rules).toContain(RULE);
  reset();
}

const hasPip =
  spawnSync("python3", ["-c", "import pip"], { stdio: "ignore" }).status === 0;

/** A Python domain that takes its members from a package elsewhere. */
function pythonLayout(
  prefix: string,
  imports: string,
  source = `${imports}from common.kinds import KINDS\n\nCHANNELS = list(KINDS)\n`,
): void {
  if (workspace !== undefined) spare.push(workspace);
  const ws = createConsumerWorkspace(prefix);
  workspace = ws;
  seed(ws, MEMBERS);
  prove(ws, MEMBERS);
  ws.git("rm", "-q", "-f", "src/channels.ts");
  for (const init of [
    "services/__init__.py",
    "services/notifier/__init__.py",
    "common/__init__.py",
  ])
    ws.write(init, "");
  ws.write("services/notifier/channels.py", source);
  ws.write("common/kinds.py", kinds("", MEMBERS));
  ws.write(
    ".kb/symbols.yaml",
    ws
      .read(".kb/symbols.yaml")
      .replace("src/channels.ts", "services/notifier/channels.py"),
  );
  settle(ws, "load the channels from another package");
  expectGateFollows(ws, "common/kinds.py", kinds);
}

function kinds(comment: string, members: readonly string[]): string {
  return `${note("#", comment)}KINDS = ${JSON.stringify(members).replace(/"/g, "'")}\n`;
}

describe("the commit gate reads what a domain loads, the way the runtime loads it", () => {
  test("a tsconfig paths alias", () => {
    const ws = createConsumerWorkspace("kibi-staged-alias-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    ws.write(
      "tsconfig.json",
      '{ "compilerOptions": { "baseUrl": ".", "paths": { "@lib/*": ["lib/*"] } } }\n',
    );
    ws.write("lib/all.ts", owned(MEMBERS));
    ws.write(
      "src/channels.ts",
      'import { ALL } from "@lib/all";\nexport const CHANNELS = [...ALL];\n',
    );
    settle(ws, "load the channels through an alias");
    expectGateFollows(
      ws,
      "lib/all.ts",
      (comment, members) => `${note("//", comment)}${owned(members)}`,
    );
  }, 900_000);

  test("a workspace package linked under node_modules", () => {
    const ws = createConsumerWorkspace("kibi-staged-package-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    ws.write(".gitignore", "node_modules\n");
    ws.write(
      "packages/shared/package.json",
      '{ "name": "@acme/shared", "version": "1.0.0", "main": "src/index.ts" }\n',
    );
    ws.write("packages/shared/src/index.ts", owned(MEMBERS));
    mkdirSync(join(ws.root, "node_modules/@acme"), { recursive: true });
    symlinkSync(
      "../../packages/shared",
      join(ws.root, "node_modules/@acme/shared"),
    );
    ws.write(
      "src/channels.ts",
      'import { ALL } from "@acme/shared";\nexport const CHANNELS = [...ALL];\n',
    );
    settle(ws, "load the channels from a workspace package");
    expectGateFollows(
      ws,
      "packages/shared/src/index.ts",
      (comment, members) => `${note("//", comment)}${owned(members)}`,
    );
  }, 900_000);

  test("a Python package in another directory", () => {
    pythonLayout("kibi-staged-python-", "");
  }, 900_000);

  test("a tracked symlink to a directory", () => {
    const ws = createConsumerWorkspace("kibi-staged-linked-dir-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    ws.write("lib/all.ts", owned(MEMBERS));
    symlinkSync("../lib", join(ws.root, "src/shared"));
    ws.write(
      "src/channels.ts",
      'import { ALL } from "./shared/all.ts";\nexport const CHANNELS = [...ALL];\n',
    );
    settle(ws, "load the channels through a linked directory");
    expectGateFollows(
      ws,
      "lib/all.ts",
      (comment, members) => `${note("//", comment)}${owned(members)}`,
    );
  }, 900_000);

  test("a Python import written over several lines", () => {
    pythonLayout(
      "kibi-staged-parenthesized-",
      "",
      "from common import (\n    kinds,\n)\n\nCHANNELS = list(kinds.KINDS)\n",
    );
    pythonLayout(
      "kibi-staged-continued-",
      "",
      "from common import \\\n    kinds\n\nCHANNELS = list(kinds.KINDS)\n",
    );
  }, 1_800_000);

  test("a data file the code reads when it is imported", () => {
    const ws = createConsumerWorkspace("kibi-staged-data-file-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    ws.write("lib/all.json", JSON.stringify(MEMBERS));
    ws.write(
      "src/channels.ts",
      [
        'import { readFileSync } from "node:fs";',
        'export const CHANNELS = JSON.parse(readFileSync(new URL("../lib/all.json", import.meta.url), "utf8"));',
        "",
      ].join("\n"),
    );
    settle(ws, "read the channels from a data file");
    // JSON has no comments: a re-indented file is the clean edit.
    expectGateFollows(ws, "lib/all.json", (comment, members) =>
      comment === ""
        ? JSON.stringify(members)
        : `${JSON.stringify(members, null, 2)}\n`,
    );
  }, 900_000);

  test("an import() written with backticks", () => {
    const ws = createConsumerWorkspace("kibi-staged-template-import-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    ws.write("lib/all.ts", owned(MEMBERS));
    ws.write(
      "src/channels.ts",
      "const { ALL } = await import(`../lib/all.ts`);\nexport const CHANNELS = [...ALL];\n",
    );
    settle(ws, "load the channels with a template import");
    expectGateFollows(
      ws,
      "lib/all.ts",
      (comment, members) => `${note("//", comment)}${owned(members)}`,
    );
  }, 900_000);

  test.skipIf(!hasPip)(
    "a load it cannot resolve reads the whole staged tree",
    () => {
      // pip is installed, not standard and not in the tree: it cannot be placed.
      pythonLayout("kibi-staged-whole-", "import pip\n");
    },
    900_000,
  );
});

const hasNodeSqlite =
  spawnSync("node", ["-e", 'require("node:sqlite")'], { stdio: "ignore" })
    .status === 0;

const hasSwipl =
  spawnSync("swipl", ["--version"], { stdio: "ignore" }).status === 0;

/**
 * A domain that reads the files around it: the proved requirement now takes
 * its members from `file`, which loads `files` the way the runtime does.
 */
function directoryLayout(
  prefix: string,
  layout: Readonly<{
    file: string;
    title?: string;
    files: Readonly<Record<string, string>>;
  }>,
): ConsumerWorkspace {
  const ws = createConsumerWorkspace(prefix);
  workspace = ws;
  seed(ws, MEMBERS);
  prove(ws, MEMBERS);
  ws.git("rm", "-q", "-f", "src/channels.ts");
  for (const [name, content] of Object.entries(layout.files))
    ws.write(name, content);
  ws.write(
    ".kb/symbols.yaml",
    ws
      .read(".kb/symbols.yaml")
      .replace("src/channels.ts", layout.file)
      .replace("title: CHANNELS", `title: ${layout.title ?? "CHANNELS"}`),
  );
  settle(ws, `read the channels from ${layout.file}`);
  return ws;
}

/**
 * A comment-only edit of the domain passes, a file that adds a member is
 * refused (however the working tree looks), and a file the read never
 * touched is ignored.
 */
function expectGateReadsAround(
  ws: ConsumerWorkspace,
  layout: Readonly<{
    file: string;
    comment: (source: string) => string;
    added: Readonly<{ file: string; content: string; original?: string }>;
  }>,
): void {
  const reset = () => ws.git("reset", "-q", "--hard", "HEAD");
  ws.write("unrelated/notes.md", "notes\n");
  ws.write("unrelated/other.json", "{}\n");
  ws.git("add", "unrelated");
  expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
  reset();
  ws.write(layout.file, layout.comment(ws.read(layout.file)));
  ws.git("add", layout.file);
  expect(stagedViolations(ws)).toMatchObject({ status: 0, rules: [] });
  reset();
  ws.write(layout.added.file, layout.added.content);
  ws.git("add", layout.added.file);
  const added = stagedViolations(ws);
  expect(added.status).toBe(1);
  expect(added.rules).toContain(RULE);
  expect(added.text).toContain("push");
  // What is staged is read, not what the working tree holds.
  if (layout.added.original !== undefined) {
    ws.write(layout.added.file, layout.added.original);
    expect(stagedViolations(ws).rules).toContain(RULE);
  }
  reset();
}

const slash = (comment: string) => (source: string) => `${comment}\n${source}`;

describe("the commit gate reads the directories and paths a domain looks at", () => {
  test("a directory checked with existsSync before it is listed", () => {
    const ws = directoryLayout("kibi-staged-exists-dir-", {
      file: "src/channels.ts",
      files: {
        "channels/email.json": "{}",
        "channels/sms.json": "{}",
        "src/channels.ts": [
          'import { existsSync, readdirSync } from "node:fs";',
          'const dir = new URL("../channels", import.meta.url);',
          'export const CHANNELS = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", "")) : [];',
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "src/channels.ts",
      comment: slash("// comment"),
      added: { file: "channels/push.json", content: "{}" },
    });
  }, 900_000);

  test("a directory listed recursively", () => {
    const ws = directoryLayout("kibi-staged-recursive-", {
      file: "src/channels.ts",
      files: {
        "channels/kinds/email.json": "{}",
        "channels/kinds/sms.json": "{}",
        "src/channels.ts": [
          'import { readdirSync } from "node:fs";',
          'export const CHANNELS = readdirSync(new URL("../channels", import.meta.url), { recursive: true }).filter((f) => String(f).endsWith(".json")).map((f) => String(f).split("/").pop()?.replace(".json", ""));',
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "src/channels.ts",
      comment: slash("// comment"),
      added: { file: "channels/kinds/push.json", content: "{}" },
    });
  }, 900_000);

  test("a directory the bounded copy holds only partly", () => {
    const ws = directoryLayout("kibi-staged-partial-dir-", {
      file: "src/channels.ts",
      files: {
        "kinds/index.ts": 'export const PREFIX = "";\n',
        "kinds/email.json": "{}",
        "kinds/sms.json": "{}",
        "src/channels.ts": [
          'import { readdirSync } from "node:fs";',
          'import { PREFIX } from "../kinds/index.ts";',
          'export const CHANNELS = readdirSync(new URL("../kinds", import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => PREFIX + f.replace(".json", ""));',
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "src/channels.ts",
      comment: slash("// comment"),
      added: { file: "kinds/push.json", content: "{}" },
    });
  }, 900_000);

  test("a Python file checked with os.path.exists before it is opened", () => {
    const ws = directoryLayout("kibi-staged-py-exists-", {
      file: "services/notifier/channels.py",
      files: {
        "services/__init__.py": "",
        "services/notifier/__init__.py": "",
        "data/extra.json": '["email", "sms"]',
        "services/notifier/channels.py": [
          "import json, os",
          "_P = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'extra.json')",
          "CHANNELS = json.load(open(_P)) if os.path.exists(_P) else []",
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "services/notifier/channels.py",
      comment: slash("# comment"),
      added: {
        file: "data/extra.json",
        content: '["email", "sms", "push"]',
        original: '["email", "sms"]',
      },
    });
  }, 900_000);

  test("a recursive listing whose copy holds a subdirectory only partly", () => {
    const ws = directoryLayout("kibi-staged-recursive-partial-", {
      file: "src/channels.ts",
      files: {
        "channels/kinds/prefix.ts": 'export const PREFIX = "";\n',
        "channels/kinds/email.json": "{}",
        "channels/kinds/sms.json": "{}",
        "src/channels.ts": [
          'import { readdirSync } from "node:fs";',
          'import { PREFIX } from "../channels/kinds/prefix.ts";',
          'export const CHANNELS = readdirSync(new URL("../channels", import.meta.url), { recursive: true }).filter((f) => String(f).endsWith(".json")).map((f) => PREFIX + String(f).split("/").pop()?.replace(".json", ""));',
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "src/channels.ts",
      comment: slash("// comment"),
      added: { file: "channels/kinds/push.json", content: "{}" },
    });
  }, 900_000);

  test.skipIf(!hasSwipl)(
    "a SWI-Prolog domain that reads terms from a data file with an unlisted extension",
    () => {
      const ws = directoryLayout("kibi-staged-prolog-db-", {
        file: "src/channels.pl",
        title: "channel/1",
        files: {
          "data/channels.db": "kind(email).\nkind(sms).\n",
          "src/channels.pl": [
            ":- module(channels, [channel/1]).",
            ":- dynamic kind/1.",
            ":- initialization(load_kinds).",
            "load_kinds :- open('data/channels.db', read, S), call_cleanup(rd(S), close(S)).",
            "rd(S) :- read(S, T), ( T == end_of_file -> true ; assertz(T), rd(S) ).",
            "channel(C) :- kind(C).",
            "",
          ].join("\n"),
        },
      });
      expectGateReadsAround(ws, {
        file: "src/channels.pl",
        comment: slash("% comment"),
        added: {
          file: "data/channels.db",
          content: "kind(email).\nkind(sms).\nkind(push).\n",
          original: "kind(email).\nkind(sms).\n",
        },
      });
    },
    900_000,
  );

  test.skipIf(!hasSwipl)(
    "a SWI-Prolog domain that lists a directory of Markdown files",
    () => {
      const ws = directoryLayout("kibi-staged-prolog-md-", {
        file: "src/channels.pl",
        title: "channel/1",
        files: {
          "docs/channels/email.md": "x",
          "docs/channels/sms.md": "x",
          "src/channels.pl": [
            ":- module(channels, [channel/1]).",
            "channel(C) :- expand_file_name('docs/channels/*.md', Fs), member(F, Fs), file_base_name(F, B), file_name_extension(C, md, B).",
            "",
          ].join("\n"),
        },
      });
      expectGateReadsAround(ws, {
        file: "src/channels.pl",
        comment: slash("% comment"),
        added: { file: "docs/channels/push.md", content: "x" },
      });
    },
    900_000,
  );

  test.skipIf(!hasNodeSqlite)(
    "a JS domain that reads a tracked SQLite file",
    () => {
      const ws = directoryLayout("kibi-staged-sqlite-", {
        file: "src/channels.ts",
        files: {
          "src/channels.ts": [
            'import { DatabaseSync } from "node:sqlite";',
            'const db = new DatabaseSync(new URL("../data/channels.db", import.meta.url).pathname, { readOnly: true });',
            'export const CHANNELS = db.prepare("select name from channel").all().map((row) => String(row.name));',
            "",
          ].join("\n"),
        },
      });
      const fill = (names: string[]) =>
        spawnSync(
          "node",
          [
            "-e",
            [
              'const { DatabaseSync } = require("node:sqlite");',
              'const db = new DatabaseSync("data/channels.db");',
              'db.exec("create table if not exists channel (name text)");',
              `for (const n of ${JSON.stringify(names)}) db.prepare("insert into channel values (?)").run(n);`,
              "db.close();",
            ].join("\n"),
          ],
          { cwd: ws.root, stdio: "ignore" },
        );
      mkdirSync(join(ws.root, "data"), { recursive: true });
      fill(["email", "sms"]);
      settle(ws, "track the channels database");
      // A row added to the tracked database is refused.
      fill(["push"]);
      ws.git("add", "data/channels.db");
      const added = stagedViolations(ws);
      expect(added.status).toBe(1);
      expect(added.rules).toContain(RULE);
    },
    900_000,
  );

  test("a JS domain that globs Markdown files", () => {
    const ws = directoryLayout("kibi-staged-glob-md-", {
      file: "src/channels.ts",
      files: {
        "docs/channels/email.md": "x",
        "docs/channels/sms.md": "x",
        "src/channels.ts": [
          'import { globSync } from "node:fs";',
          'import { fileURLToPath } from "node:url";',
          'const root = fileURLToPath(new URL("..", import.meta.url));',
          'export const CHANNELS = globSync("docs/channels/*.md", { cwd: root }).map((f) => f.split("/").pop()!.replace(".md", ""));',
          "",
        ].join("\n"),
      },
    });
    expectGateReadsAround(ws, {
      file: "src/channels.ts",
      comment: slash("// comment"),
      added: { file: "docs/channels/push.md", content: "x" },
    });
  }, 900_000);

  test.skipIf(!hasSwipl)(
    "a SWI-Prolog domain that reads a CSV file through an autoloaded library",
    () => {
      const ws = directoryLayout("kibi-staged-prolog-csv-", {
        file: "src/channels.pl",
        title: "channel/1",
        files: {
          "data/channels.csv": "email\nsms\n",
          "src/channels.pl": [
            ":- module(channels, [channel/1]).",
            "channel(C) :- csv_read_file('data/channels.csv', Rows), member(row(C), Rows).",
            "",
          ].join("\n"),
        },
      });
      expectGateReadsAround(ws, {
        file: "src/channels.pl",
        comment: slash("% comment"),
        added: {
          file: "data/channels.csv",
          content: "email\nsms\npush\n",
          original: "email\nsms\n",
        },
      });
    },
    900_000,
  );

  test.skipIf(!hasSwipl)(
    "a SWI-Prolog domain that lists a directory through an autoloaded library",
    () => {
      const ws = directoryLayout("kibi-staged-prolog-dir-", {
        file: "src/channels.pl",
        title: "channel/1",
        files: {
          "channels/email.json": "{}",
          "channels/sms.json": "{}",
          "src/channels.pl": [
            ":- module(channels, [channel/1]).",
            "channel(C) :- directory_member('channels', F, [extensions([json])]), file_base_name(F, B), file_name_extension(C, json, B).",
            "",
          ].join("\n"),
        },
      });
      expectGateReadsAround(ws, {
        file: "src/channels.pl",
        comment: slash("% comment"),
        added: { file: "channels/push.json", content: "{}" },
      });
    },
    900_000,
  );

  test.skipIf(!hasSwipl)(
    "a SWI-Prolog domain that reads a data file with a library the gate does not know",
    () => {
      const ws = directoryLayout("kibi-staged-prolog-read-", {
        file: "src/channels.pl",
        title: "channel/1",
        files: {
          "data/channels.txt": "email\nsms\n",
          "src/channels.pl": [
            ":- module(channels, [channel/1]).",
            ":- use_module(library(pure_input)).",
            ":- use_module(library(dcg/basics)).",
            "lines([L|Ls]) --> string_without(`\\n`, L), `\\n`, !, lines(Ls).",
            "lines([]) --> [].",
            "channel(C) :- phrase_from_file(lines(Ls), 'data/channels.txt'), member(L, Ls), atom_codes(C, L).",
            "",
          ].join("\n"),
        },
      });
      expectGateReadsAround(ws, {
        file: "src/channels.pl",
        comment: slash("% comment"),
        added: {
          file: "data/channels.txt",
          content: "email\nsms\npush\n",
          original: "email\nsms\n",
        },
      });
    },
    900_000,
  );
});

describe("the commit gate does not list the whole tree", () => {
  test("a repository with a tree too large to list in one buffer", () => {
    const ws = createConsumerWorkspace("kibi-staged-large-");
    workspace = ws;
    seed(ws, MEMBERS);
    prove(ws, MEMBERS);
    const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], {
      cwd: ws.root,
      input: "padding\n",
      encoding: "utf8",
    }).trim();
    // Deep paths: a full recursive listing of this tree exceeds a 64 MiB
    // buffer with a few thousand entries.
    const folder = Array.from({ length: 15 }, () => `d${"x".repeat(240)}`).join(
      "/",
    );
    const rows: string[] = [];
    for (let entry = 0; entry < 20_000; entry += 1)
      rows.push(`100644 ${blob} 0\tpad/${folder}/f${entry}`);
    execFileSync("git", ["update-index", "--add", "--index-info"], {
      cwd: ws.root,
      input: `${rows.join("\n")}\n`,
      maxBuffer: 1024 * 1024 * 1024,
    });
    ws.git("commit", "-q", "-m", "a very large index");
    ws.write("src/channels.ts", `// comment\n${channels(MEMBERS)}`);
    ws.git("add", "src/channels.ts");
    // The tracked paths are not on disk, so no workspace snapshot exists and
    // the proof's witnesses cannot be judged; the members are still read.
    const staged = stagedViolations(ws);
    expect(staged.text).not.toContain("ENOBUFS");
    expect(staged.text).not.toContain("cannot be read");
    expect(staged.text).toContain('"members":["email","sms"]');
    ws.write("src/channels.ts", channels([...MEMBERS, "push"]));
    ws.git("add", "src/channels.ts");
    const added = stagedViolations(ws);
    expect(added.text).not.toContain("ENOBUFS");
    expect(added.text).toContain("push, which the fact does not name");
  }, 1_800_000);
});
