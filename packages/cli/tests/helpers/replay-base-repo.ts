import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** One firm requirement, its test and the code the test covers. */
export type ReplayCase = Readonly<{
  /** The test's id suffix: TEST-<name>, REQ-<name>. */
  name: string;
  /** The shell the test runs at base and at head. */
  baseTest: string;
  headTest: string;
  baseCode?: string;
  headCode?: string;
  integration?: "plain" | "reporting";
  /** A new title for the requirement at head: the range rewords it. */
  headTitle?: string;
}>;

export type ReplayRepo = Readonly<{
  root: string;
  base: string;
  head: string;
  write(file: string, content: string): void;
  git(...args: string[]): string;
}>;

const RUNNER = `
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const ids = JSON.parse(process.env.KIBI_PROOF_TEST_IDS);
const tests = [];
let code = 0;
for (const id of ids) {
  const run = spawnSync("sh", ["tests/" + id + ".sh"], { encoding: "utf8" });
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  const outcome = run.status === 0 ? "passed" : "failed";
  if (run.status !== 0) code = 1;
  tests.push({
    test_id: id,
    outcome,
    steps: [{ step_index: 1, command: ["sh", "tests/" + id + ".sh"], outcome, exit_code: run.status }],
  });
}
if (process.argv[2] === "report")
  writeFileSync(
    process.env.KIBI_PROOF_TEST_REPORT,
    JSON.stringify({ version: "kibi.proof-test-report.v1", tests }),
  );
process.exit(code);
`;

function requirementDocument(name: string, title: string): string {
  return `---\nid: REQ-${name}\ntype: req\ntitle: ${title}\nstatus: open\nfirmness: firm\n---\n${title}.\n`;
}

/** Every file of the base fixture: integrations, runner, KB and each case. */
export function replayBaseFiles(
  cases: readonly ReplayCase[],
): Record<string, string> {
  const files: Record<string, string> = {
    ".gitignore": "node_modules/\ndist/\n.kb/proof/runs/\n",
    "scripts/run.mjs": RUNNER,
    ".kb/proof/integrations.json": JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "plain",
          producer: "command",
          command: ["node", "scripts/run.mjs"],
          artifact: ".kb/proof/runs/plain.json",
        },
        {
          id: "reporting",
          producer: "command",
          command: ["node", "scripts/run.mjs", "report"],
          artifact: ".kb/proof/runs/reporting.json",
        },
        {
          id: "native",
          producer: "native-thing",
          command: ["node", "scripts/run.mjs"],
        },
      ],
    }),
  };
  const symbols: string[] = [];
  const links: string[] = [];
  for (const item of cases) {
    const name = item.name;
    files[`.kb/requirements/REQ-${name}.md`] = requirementDocument(
      name,
      `Rule ${name}`,
    );
    files[`.kb/scenarios/SCEN-${name}.md`] =
      `---\nid: SCEN-${name}\ntype: scenario\ntitle: Scenario ${name}\nstatus: active\n---\nScenario ${name}.\n`;
    files[`.kb/tests/TEST-${name}.md`] =
      `---\nid: TEST-${name}\ntype: test\ntitle: Test ${name}\nstatus: passing\nproof_contract:\n  version: kibi.proof-contract.v1\n  integration: ${item.integration ?? "plain"}\n  required_proofs:\n    - symbol_id: SYM-test-${name}\n      target: default\n  success_policy: all_required_first_attempt\n---\nTest ${name}.\n`;
    symbols.push(
      `  - id: SYM-test-${name}\n    title: test ${name}\n    sourceFile: tests/TEST-${name}.sh\n    status: active\n    relationships:\n      - type: executable_for\n        target: TEST-${name}`,
      `  - id: SYM-code-${name}\n    title: code ${name}\n    sourceFile: src/${name}.txt\n    status: active\n    relationships:\n      - type: covered_by\n        target: TEST-${name}`,
    );
    links.push(
      `  - type: specified_by\n    from: REQ-${name}\n    to: SCEN-${name}`,
      `  - type: verified_by\n    from: SCEN-${name}\n    to: TEST-${name}`,
    );
    files[`tests/TEST-${name}.sh`] = item.baseTest;
    files[`src/${name}.txt`] = item.baseCode ?? "1\n";
  }
  files[".kb/symbols.yaml"] = `symbols:\n${symbols.join("\n")}\n`;
  files[".kb/relationships/00.yaml"] = `relationships:\n${links.join("\n")}\n`;
  return files;
}

/** The files the head commit changes: tests, code and reworded requirements. */
export function replayHeadFiles(
  cases: readonly ReplayCase[],
): Record<string, string> {
  const files: Record<string, string> = {};
  for (const item of cases) {
    if (item.headTitle !== undefined)
      files[`.kb/requirements/REQ-${item.name}.md`] = requirementDocument(
        item.name,
        item.headTitle,
      );
    files[`tests/TEST-${item.name}.sh`] = item.headTest;
    files[`src/${item.name}.txt`] = item.headCode ?? "2\n";
  }
  return files;
}

/**
 * A Git repository with a base and a head commit. Each case is a firm
 * requirement verified by one test whose shell source and covered code
 * change between the commits.
 */
export function makeReplayRepo(cases: readonly ReplayCase[]): ReplayRepo {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-replay-repo-"));
  const write = (file: string, content: string): void => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  const git = (...args: string[]): string =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" }).toString().trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "replay@example.test");
  git("config", "user.name", "replay");
  for (const [file, content] of Object.entries(replayBaseFiles(cases)))
    write(file, content);
  git("add", "-A");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  for (const [file, content] of Object.entries(replayHeadFiles(cases)))
    write(file, content);
  git("add", "-A");
  git("commit", "-qm", "head");
  return { root, base, head: git("rev-parse", "HEAD"), write, git };
}
