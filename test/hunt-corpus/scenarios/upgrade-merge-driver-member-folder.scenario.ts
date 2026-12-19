import { installKibi } from "../../../packages/cli/tests/helpers/awkward-workspace.js";
import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "upgrade-merge-driver-member-folder",
  findings: [16],
  summary:
    "kibi hooks install sets a merge driver only if it can run when Kibi is installed in a member folder",
  expect: {
    // Either no driver was set, or the driver command resolves Kibi from the repository root.
    includes: [/merge driver: (not set|resolves, exit 0)/],
    excludes: ["ENOVERSIONS", "No versions available for kibi"],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    installKibi(repo, context.side.kibi);
    repo.write(
      ".gitattributes",
      ".kb/symbols.yaml merge=kibi\n.kb/relationships/*.yaml merge=kibi\n",
    );
    repo.commitAll("base");
    const install = await project.kibi(["hooks", "install"]);
    context.observe("kibi hooks install", install);
    const driver = (() => {
      try {
        return repo.git("config", "--get", "merge.kibi.driver").trim();
      } catch {
        return "";
      }
    })();
    if (driver === "") {
      context.observe("merge driver", "merge driver: not set");
      return;
    }
    context.observe("configured driver", driver);
    const probe = driver.replace(/merge-driver.*$/, "--version");
    const result = await context.run("sh", ["-c", probe], {
      cwd: repo.root,
      timeoutMs: 60_000,
    });
    context.observe(
      "merge driver",
      `merge driver: ${result.code === 0 ? "resolves, exit 0" : `does not resolve, exit ${result.code}`}\n${result.stderr}`,
    );
  },
};
export default scenario;
