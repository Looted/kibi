import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-upsert-closes-firm-requirement",
  findings: [2, 25],
  summary:
    "an agent cannot close a firm requirement with kb_upsert, and the refusal keeps its code",
  expect: {
    includes: ["FIRM_DECISION_LOCKED"],
    excludes: ["status: closed"],
  },
  pendingFix:
    "finding 2 (related): RETIRED_STATUSES has no closed, so FIRM_DECISION_LOCKED never fires for it",
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    context.observe(
      "upsert status closed",
      await project.route("upsert", {
        type: "req",
        id: REFUND_CAP.id,
        properties: { status: "closed" },
      }),
    );
    const status = project.repo
      .read(`.kb/requirements/${REFUND_CAP.id}.md`)
      .split("\n")
      .find((line) => line.startsWith("status:"));
    context.observe("requirement file", String(status));
  },
};
export default scenario;
