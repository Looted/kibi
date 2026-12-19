import { afterEach, describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { symlinkSync, writeFileSync } from "node:fs";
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

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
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
