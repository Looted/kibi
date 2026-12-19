import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "upgrade-gc-quarantine-untracked",
  findings: [36],
  summary:
    "kibi gc --force leaves the quarantine directory ignored, not untracked",
  expect: {
    includes: ["git status after gc: clean"],
    excludes: [".kb/quarantine/"],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    repo.commitAll("base");
    repo.git("checkout", "-q", "-b", "topic");
    await project.sync();
    repo.git("checkout", "-q", "main");
    await project.sync();
    repo.git("branch", "-q", "-D", "topic");
    const gc = await project.kibi(["gc", "--force"]);
    context.observe("kibi gc --force", `gc --force: exit ${gc.code}`);
    const status = repo.git("status", "--short").trim();
    context.observe(
      "git status",
      status === ""
        ? "git status after gc: clean"
        : `git status after gc:\n${status}`,
    );
  },
};
export default scenario;
