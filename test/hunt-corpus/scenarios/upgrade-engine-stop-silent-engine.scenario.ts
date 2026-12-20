import {
  findProcesses,
  freezeProcesses,
} from "../../../packages/cli/tests/helpers/awkward-workspace.js";
import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, outcome, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "upgrade-engine-stop-silent-engine",
  findings: [18],
  summary:
    "kibi engine stop ends with ENGINE_STOP_TIMEOUT when the engine is alive but never answers",
  expect: {
    includes: [
      "ENGINE_STOP_TIMEOUT",
      "Kibi engine did not stop within",
      "still running as pid",
    ],
    excludes: ["timed out"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    await project.sync();
    const pids = findProcesses(
      `engine-daemon.js --workspace ${project.repo.root}`,
    );
    context.observe(
      "engine daemon processes found",
      pids.length > 0 ? "found" : "none",
    );
    const thaw = freezeProcesses(pids);
    try {
      context.observe(
        "kibi engine stop with a frozen engine",
        await project.kibi(["engine", "stop"], { timeoutMs: 20_000 }),
      );
    } finally {
      thaw();
    }
    context.observe(
      "kibi engine stop after the engine is released",
      outcome(await project.kibi(["engine", "stop"], { timeoutMs: 60_000 })),
    );
  },
};
export default scenario;
