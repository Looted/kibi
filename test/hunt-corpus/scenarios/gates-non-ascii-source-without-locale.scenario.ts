import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, writeRequirement } from "../support.js";

const scenario: Scenario = {
  id: "gates-non-ascii-source-without-locale",
  findings: [11],
  summary:
    "sync and check work with a non-ASCII sourceFile when LANG and LC_ALL are unset",
  expect: {
    includes: ["## kibi sync\n(exit 0)"],
    excludes: ["stale branch generation"],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    writeRequirement(repo, {
      id: "REQ-one",
      title: "One",
      statement: "Alpha must return its argument.",
    });
    const source =
      "export function alpha(a: number): number {\n  return a;\n}\n";
    repo.write("src/a.ts", source);
    repo.write("src/ünï.ts", source);
    repo.write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-alpha\n    title: alpha\n    sourceFile: src/a.ts\n    relationships:\n      - type: implements\n        target: REQ-one\n  - id: SYM-delta\n    title: alpha\n    sourceFile: src/ünï.ts\n    relationships:\n      - type: implements\n        target: REQ-one\n",
    );
    repo.commitAll("base");
    context.observe("kibi sync", await project.sync());
    context.observe("kibi check", await project.kibi(["check"]));
  },
};
export default scenario;
