import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, writeRequirement } from "../support.js";

const STATEMENT = "API keys must expire ninety days after they are created.";

const scenario: Scenario = {
  id: "gates-evidence-floor-stem-differs",
  findings: [1],
  summary:
    "the commit gate runs the evidence floor for a requirement whose file name is not its id",
  expect: {
    includes: ["[evidence-floor] REQ-key-expiry", "exit 1"],
    excludes: ["No violations found"],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    writeRequirement(repo, {
      id: "REQ-key-expiry",
      title: "API keys expire",
      statement: STATEMENT,
    });
    repo.write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-a\n    title: expireKey\n    sourceFile: src/keys.ts\n    relationships:\n      - type: implements\n        target: REQ-key-expiry\n",
    );
    repo.write(
      "src/keys.ts",
      "export function expireKey(c: number, now: number): boolean {\n  return now - c > 90;\n}\n",
    );
    repo.commitAll("base");
    await project.sync();
    repo.commitAll("sync");
    repo.write(
      ".kb/requirements/key-expiry.md",
      repo
        .read(".kb/requirements/key-expiry.md")
        .replace("status: open", "status: open\nrequired_evidence: tested"),
    );
    repo.git("add", "-A");
    context.observe(
      "kibi check --staged",
      await project.kibi(["check", "--staged"]),
    );
    context.observe(
      "kb_check changed",
      await project.route("check", { changed: true }),
    );
  },
};
export default scenario;
